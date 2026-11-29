/**
 * The built dictionary's quality gates (scripts/etl/qualityChecks.js): every hard invariant is 0, every budget (a known
 * defect counted from an audit) stays at or under scripts/etl/data/qualityBaseline.json, and the golden words and verb
 * pairs (fixtures/goldenWords.json) keep their right values. Skipped when dict.db isn't built; DICT_DB checks another
 * build.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');

const { BUDGETS, INVARIANTS } = require('../qualityChecks');
const baseline = require('../data/qualityBaseline.json');
const golden = require('./fixtures/goldenWords.json');

const DICT = process.env.DICT_DB ? path.resolve(process.env.DICT_DB) : path.resolve(__dirname, '../../../assets/dict.db');
const describeIfBuilt = fs.existsSync(DICT) ? describe : describe.skip;

describeIfBuilt('dict.db quality', () => {
  let db;
  beforeAll(() => {
    const { DatabaseSync } = require('node:sqlite');
    db = new DatabaseSync(DICT, { readOnly: true, timeout: 10000 });
  });
  afterAll(() => db.close());

  it.each(Object.keys(INVARIANTS))('holds the invariant %s', (name) => {
    const { count, examples } = INVARIANTS[name](db);
    expect({ name, count, examples }).toEqual({ name, count: 0, examples: [] });
  });

  it('has a baseline for every budget and no stale names', () => {
    expect(Object.keys(baseline).sort()).toEqual(Object.keys(BUDGETS).sort());
  });

  it.each(Object.keys(BUDGETS))('keeps %s within its budget', (name) => {
    const { count, examples } = BUDGETS[name](db);
    const allowed = baseline[name];
    if (count > allowed) {
      throw new Error(`${name} rose from ${allowed} to ${count}:\n  ${examples.join('\n  ')}`);
    }
    if (count < allowed) console.warn(`lower qualityBaseline.json ${name} to ${count}`);
  });

  const findWord = (word, reading) =>
    db
      .prepare('SELECT id, common, conjugation, vocab_jlpt, furigana FROM words WHERE word = ? AND reading = ? ORDER BY common DESC, id')
      .get(word, reading);

  it.each(golden.words.map((g) => [`${g.word}【${g.reading}】`, g]))('keeps the golden word %s', (_, g) => {
    const row = findWord(g.word, g.reading);
    expect(row).toBeDefined();
    const actual = {};
    for (const key of Object.keys(g.expect)) actual[key] = key === 'furigana' ? JSON.parse(row.furigana) : row[key];
    expect(actual).toEqual(g.expect);
  });

  /** "開く:あく" (or a bare spelling) -> every word id it names. */
  const ids = (ref) => {
    const [word, reading] = ref.split(':');
    const rows = reading
      ? db.prepare('SELECT id FROM words WHERE word = ? AND reading = ?').all(word, reading)
      : db.prepare('SELECT id FROM words WHERE word = ?').all(word);
    return rows.map((r) => r.id);
  };
  const paired = (a, b) => {
    const pair = db.prepare('SELECT 1 FROM verb_pairs WHERE intransitive_id = ? AND transitive_id = ?');
    return ids(a).some((i) => ids(b).some((t) => pair.get(i, t) !== undefined));
  };

  it.each(golden.pairs.present)('pairs %s with %s', (a, b) => {
    expect(paired(a, b)).toBe(true);
  });

  it.each(golden.pairs.absent)('does not pair %s with %s', (a, b) => {
    expect([ids(a).length > 0, ids(b).length > 0]).toEqual([true, true]); // both words exist
    expect(paired(a, b)).toBe(false);
  });
});

describe('the commonReadingKept entry rule', () => {
  const { ENTRY_RULES } = require('../validate');
  const run = (rows, readings) => {
    const { DatabaseSync } = require('node:sqlite');
    const memory = new DatabaseSync(':memory:');
    memory.exec('CREATE TABLE words (id INTEGER PRIMARY KEY, common INTEGER NOT NULL)');
    for (const [id, common] of rows) memory.prepare('INSERT INTO words (id, common) VALUES (?, ?)').run(id, common);
    const result = ENTRY_RULES.commonReadingKept(memory, { commonKanaReadings: readings });
    memory.close();
    return result;
  };

  it('passes an entry with a common row, kana or kanji, and fails one stored less common or missing', () => {
    const readings = [
      { entSeq: 1, reading: 'いけない' },
      { entSeq: 2, reading: 'ひらける' },
    ];
    expect(run([[199, 1], [200, 1], [299, 0]], readings).count).toBe(0);
    expect(run([[199, 0], [200, 1]], readings).count).toBe(1); // entry 1 is less common
    expect(run([[199, 1]], readings).examples).toEqual(['ひらける (JMdict 2, not stored)']);
    expect(run([[199, 0], [299, 0]], readings).examples).toEqual([
      'いけない (JMdict 1, stored as less common)',
      'ひらける (JMdict 2, stored as less common)',
    ]);
  });
});
