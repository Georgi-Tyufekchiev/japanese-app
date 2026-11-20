/**
 * The built assets/dict.db against the Tatoeba export and the Tanaka index: every sentence has its own id (the second
 * number of #ID=x_y for an index line, not the first, which different Japanese sentences with the same English share;
 * or the id of a new line) and is Tatoeba's current line with that id, and every example link points at a sentence that
 * contains the word as it is written there. Skipped when dict.db isn't built.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const { readTatoebaText, tatoebaFile } = require('../sources');
const { parseJapaneseSentences } = require('../tatoeba');

const DICT = path.resolve(__dirname, '../../../assets/dict.db');
const CACHE = path.resolve(__dirname, '../../../.etl-cache');
const CORPUS = path.join(CACHE, 'examples.utf.gz');
const cached = (key) => fs.existsSync(tatoebaFile(CACHE, key));
const describeIfBuilt = fs.existsSync(DICT) ? describe : describe.skip;

describeIfBuilt('sentences in dict.db', () => {
  let db;
  beforeAll(() => {
    const { DatabaseSync } = require('node:sqlite');
    db = new DatabaseSync(DICT, { readOnly: true, timeout: 10000 });
  });
  afterAll(() => db.close());

  it('every example link points at a sentence that contains the word as written', () => {
    const rows = db
      .prepare(
        `SELECT sw.word_id AS wordId, sw.surface, sw.sentence_id AS sentenceId, s.japanese
         FROM sentence_words sw LEFT JOIN sentences s ON s.id = sw.sentence_id`,
      )
      .all();
    expect(rows.length).toBeGreaterThan(0);
    const missing = rows.filter((r) => r.japanese === null || !r.japanese.includes(r.surface));
    expect(missing.slice(0, 10)).toEqual([]);
  });

  it('the surface is one of the word spellings or readings, or an inflected form that starts like one', () => {
    const forms = new Map();
    for (const { word_id: id, form } of db.prepare('SELECT word_id, form FROM word_forms').all()) {
      if (!forms.has(id)) forms.set(id, []);
      forms.get(id).push(form);
    }
    const rows = db.prepare('SELECT word_id AS wordId, surface FROM sentence_words').all();
    // The Tanaka form is inflected (買う -> かった), so only the stem's first character is held to the word.
    const stray = rows.filter((r) => {
      const own = forms.get(r.wordId) ?? [];
      return !own.some((f) => r.surface === f || r.surface.startsWith(f[0]) || r.surface.includes(f.slice(0, -1)));
    });
    expect(stray.length / rows.length).toBeLessThan(0.02);
  });

  it("a sentence is Tatoeba's line with that id (the index's #ID=x_y, y, or a new line)", () => {
    if (!cached('sentences')) return;
    const tatoeba = new Map(parseJapaneseSentences(readTatoebaText(CACHE, 'sentences')).map((l) => [l.id, l.text]));
    // AI-written lines (flag 256, docs/tatoeba.md 8.6) are not Tatoeba's.
    const stored = db.prepare('SELECT id, japanese FROM sentences WHERE (flags & 256) = 0').all();
    expect(stored.length).toBeGreaterThan(1000);
    expect(stored.filter((s) => tatoeba.get(s.id) !== s.japanese).slice(0, 10)).toEqual([]);
    expect(new Set(stored.map((s) => s.id)).size).toBe(stored.length);
    expect(new Set(stored.map((s) => s.japanese)).size).toBe(stored.length);
  });

  it('the index lines are still stored, corrected where Tatoeba corrected them, and the new lines come on top', () => {
    if (!cached('sentences') || !fs.existsSync(CORPUS)) return;
    const text = zlib.gunzipSync(fs.readFileSync(CORPUS)).toString('utf8').replace(/\r\n/g, '\n');
    const indexed = new Map();
    for (const line of text.split('\n')) {
      const m = /^A: (.*?)\t(.*?)#ID=\d+_(\d+)$/.exec(line);
      if (m) indexed.set(Number(m[3]), m[1]);
    }
    const stored = db.prepare('SELECT id, japanese FROM sentences').all();
    const fromIndex = stored.filter((s) => indexed.has(s.id));
    expect(fromIndex.length).toBeGreaterThan(40000);
    // Only the 84 lines Tatoeba corrected since the pinned file differ from it.
    expect(fromIndex.filter((s) => indexed.get(s.id) !== s.japanese).length).toBeLessThanOrEqual(84);
    expect(stored.length - fromIndex.length).toBeGreaterThan(10000);
  });

  it('stores no line over 100 characters', () => {
    expect(db.prepare('SELECT COUNT(*) AS n FROM sentences WHERE length(japanese) > 100').get().n).toBe(0);
  });

  it('an AI-written line is linked to its word alone, which has no other sentence, at the lowest quality', () => {
    const ai = db.prepare('SELECT id, quality, flags FROM sentences WHERE (flags & 256) <> 0').all();
    expect(ai.length).toBeGreaterThan(0);
    expect(ai.filter((s) => s.quality !== 0 || s.flags !== 256 || s.id < 1_000_000_000)).toEqual([]);
    const links = db.prepare('SELECT sentence_id AS id, word_id AS wordId FROM sentence_words WHERE sentence_id >= 1000000000').all();
    expect(links.map((l) => l.id).sort()).toEqual(ai.map((s) => s.id).sort());
    expect(links.filter((l) => l.id !== 1_000_000_000 + l.wordId)).toEqual([]);
    const shared = db
      .prepare(
        `SELECT sw.word_id FROM sentence_words sw JOIN sentences s ON s.id = sw.sentence_id
          WHERE sw.word_id IN (SELECT word_id FROM sentence_words WHERE sentence_id >= 1000000000) AND (s.flags & 256) = 0`,
      )
      .all();
    expect(shared).toEqual([]);
  });
});
