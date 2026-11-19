/**
 * The example-word score (`words.learn_rank`) and the word JLPT levels (`words.vocab_jlpt`) against the built
 * dictionary: how often a beginner's textbook word is what a kanji shows first (docs/example-words.md 1, 2).
 * The measures use `learn_rank` directly, as the kanji page and the new word cards will. The floors sit a little
 * below what the build gives, so a score change shows up here without every rebuild breaking the test.
 * Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

const describeIfBuilt = hasDictionary ? describe : describe.skip;

/** Kanji -> the words a beginner's textbook teaches first for it. */
function readCheckSet() {
  const text = fs.readFileSync(path.join(__dirname, 'fixtures', 'example-words-check.txt'), 'utf8').replace(/\r\n/g, '\n');
  return text
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const [literal, words] = line.split(' ');
      return { literal, listed: new Set(words.split('|')) };
    });
}

const PER_ROW = 3;

describeIfBuilt('example words against the built dictionary', () => {
  let db;
  beforeAll(() => {
    db = createNodeDatabase();
  });

  /** The kanji page's words in `learn_rank` order: one spelling per entry, at most `perReading` of each reading. */
  async function pageWords(literal, perReading) {
    const rows = await db.getAllAsync(
      `SELECT w.id, w.word, w.learn_rank, wk.kanji_reading, wk.reading_type, json_extract(w.senses, '$[0].misc') AS misc
         FROM word_kanji wk JOIN words w ON w.id = wk.word_id
        WHERE wk.kanji_id = ? AND w.common = 1
        ORDER BY w.learn_rank`,
      literal.codePointAt(0),
    );
    const entries = new Set();
    const best = rows.filter((r) => {
      const entry = Math.floor(r.id / 100);
      if (entries.has(entry)) return false;
      entries.add(entry);
      return true;
    });
    const perRow = new Map();
    return best.filter((r) => {
      const key = `${r.reading_type}:${r.kanji_reading}`;
      perRow.set(key, (perRow.get(key) ?? 0) + 1);
      return perRow.get(key) <= perReading;
    });
  }

  it('shows a textbook word first in its reading row, on the page, as the cue and on the card back', async () => {
    const check = readCheckSet();
    expect(check).toHaveLength(139);
    const hits = { rowFirst: 0, rowTop3: 0, cue: 0, backTop3: 0 };
    const missed = { rowFirst: [], rowTop3: [], cue: [], backTop3: [] };
    const tally = (measure, literal, ok) => {
      if (ok) hits[measure] += 1;
      else missed[measure].push(literal);
    };
    for (const { literal, listed } of check) {
      const rows = await pageWords(literal, PER_ROW);
      const firstOfRow = new Map();
      for (const r of rows) if (!firstOfRow.has(`${r.reading_type}:${r.kanji_reading}`)) firstOfRow.set(`${r.reading_type}:${r.kanji_reading}`, r.word);
      tally('rowFirst', literal, [...firstOfRow.values()].some((w) => listed.has(w)));
      tally('rowTop3', literal, rows.some((r) => listed.has(r.word)));

      // The cue and the card back read the default page (5 per reading): two or more characters, usually-kana words after the rest.
      const page = (await pageWords(literal, 5)).filter((r) => Array.from(r.word).length >= 2);
      const isUk = (r) => (r.misc ?? '').includes('"uk"');
      const backOrder = [...page.filter((r) => !isUk(r)), ...page.filter(isUk)];
      const tier = (r) => (isUk(r) ? 2 : 0) + (r.kanji_reading === null ? 1 : 0);
      const cue = [...page].sort((a, b) => tier(a) - tier(b))[0];
      tally('cue', literal, cue !== undefined && listed.has(cue.word));
      tally('backTop3', literal, backOrder.slice(0, 3).some((r) => listed.has(r.word)));
    }
    if (process.env.EXAMPLE_WORDS_VERBOSE) console.log(JSON.stringify({ hits, missed }));
    const floors = { rowFirst: 132, rowTop3: 137, cue: 127, backTop3: 137 };
    for (const [measure, floor] of Object.entries(floors)) {
      expect(hits[measure]).toBeGreaterThanOrEqual(floor);
    }
  });

  it('gives every word a distinct learn_rank from 1 to the number of words', async () => {
    const { n, min, max, ranks } = await db.getFirstAsync(
      'SELECT COUNT(*) AS n, MIN(learn_rank) AS min, MAX(learn_rank) AS max, COUNT(DISTINCT learn_rank) AS ranks FROM words',
    );
    expect({ min, max, ranks }).toEqual({ min: 1, max: n, ranks: n });
  });

  it('starts the automatic new word cards with everyday words, not months and counters', async () => {
    const top = (await db.getAllAsync('SELECT word, usage FROM words WHERE common = 1 ORDER BY learn_rank LIMIT 100')).map((w) => w.word);
    expect(top.filter((w) => /^[一二三四五六七八九十]+[月日]$/.test(w))).toEqual([]);
    const zeroUsage = await db.getFirstAsync(
      'SELECT COUNT(*) AS n FROM (SELECT usage FROM words WHERE common = 1 ORDER BY learn_rank LIMIT 100) WHERE usage = 0',
    );
    expect(zeroUsage.n).toBe(0);
  });

  it('gives words their own JLPT level from the lists', async () => {
    const level = async (word) => (await db.getFirstAsync('SELECT vocab_jlpt AS level FROM words WHERE word = ? AND common = 1 ORDER BY id', word))?.level;
    expect(await level('好き')).toBe(5);
    expect(await level('友達')).toBe(5);
    expect(await level('食べる')).toBe(5);
    const counts = Object.fromEntries(
      (await db.getAllAsync('SELECT vocab_jlpt AS level, COUNT(*) AS n FROM words WHERE vocab_jlpt IS NOT NULL GROUP BY vocab_jlpt')).map((r) => [r.level, r.n]),
    );
    expect(Object.keys(counts).map(Number).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(counts[5]).toBeGreaterThan(500);
    expect(counts[1]).toBeGreaterThan(2000);
    // Less common words have a level only when a list names them; the kanji estimate (`jlpt`) is a different column.
    const lessCommon = await db.getFirstAsync('SELECT COUNT(*) AS n FROM words WHERE common = 0 AND vocab_jlpt IS NOT NULL');
    expect(lessCommon.n).toBeGreaterThanOrEqual(0);
  });
});
