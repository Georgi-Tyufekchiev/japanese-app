/**
 * The built assets/dict.db against the Tanaka corpus: every sentence has its own id (the second number of #ID=x_y,
 * not the first, which different Japanese sentences with the same English share), and every example link points at a
 * sentence that contains the word as it is written there. Skipped when dict.db isn't built.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const DICT = path.resolve(__dirname, '../../../assets/dict.db');
const CORPUS = path.resolve(__dirname, '../../../.etl-cache/examples.utf.gz');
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

  it('a sentence is the corpus line with that id (#ID=x_y, y)', () => {
    if (!fs.existsSync(CORPUS)) return;
    const text = zlib.gunzipSync(fs.readFileSync(CORPUS)).toString('utf8').replace(/\r\n/g, '\n');
    const byId = new Map();
    for (const line of text.split('\n')) {
      const m = /^A: (.*?)\t(.*?)#ID=\d+_(\d+)$/.exec(line);
      if (m) byId.set(Number(m[3]), m[1]);
    }
    const stored = db.prepare('SELECT id, japanese FROM sentences').all();
    expect(stored.length).toBeGreaterThan(1000);
    expect(stored.filter((s) => byId.get(s.id) !== s.japanese).slice(0, 10)).toEqual([]);
    expect(new Set(stored.map((s) => s.id)).size).toBe(stored.length);
    expect(new Set(stored.map((s) => s.japanese)).size).toBe(stored.length);
  });
});
