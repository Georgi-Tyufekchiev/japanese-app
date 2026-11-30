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
      .prepare('SELECT id, common, conjugation, vocab_jlpt, furigana, pitch FROM words WHERE word = ? AND reading = ? ORDER BY common DESC, id')
      .get(word, reading);

  it.each(golden.words.map((g) => [`${g.word}【${g.reading}】`, g]))('keeps the golden word %s', (_, g) => {
    const row = findWord(g.word, g.reading);
    expect(row).toBeDefined();
    const actual = {};
    // `kanji`: each kanji's binding in word order, as "死:し.ぬ:kun" (word_kanji).
    const bindings = () =>
      db
        .prepare('SELECT kanji_id, kanji_reading, reading_type FROM word_kanji WHERE word_id = ? ORDER BY position')
        .all(row.id)
        .map((b) => `${String.fromCodePoint(b.kanji_id)}:${b.kanji_reading}:${b.reading_type}`);
    for (const key of Object.keys(g.expect)) {
      actual[key] = key === 'furigana' ? JSON.parse(row.furigana) : key === 'pitch' ? JSON.parse(row.pitch) : key === 'kanji' ? bindings() : row[key];
    }
    expect(actual).toEqual(g.expect);
  });

  // Waller's levels belong to the everyday word, not to a rare entry spelt the same (コップ, バス, パン, ペン, あれ).
  it.each(golden.noLevel)('gives word %s no JLPT level', (id) => {
    expect(db.prepare('SELECT common, vocab_jlpt FROM words WHERE id = ?').get(id)).toEqual({ common: 0, vocab_jlpt: null });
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

describe('the formsRespectRestrictions entry rule', () => {
  const { ENTRY_RULES } = require('../validate');
  const run = (forms) => {
    const { DatabaseSync } = require('node:sqlite');
    const memory = new DatabaseSync(':memory:');
    memory.exec('CREATE TABLE words (id INTEGER PRIMARY KEY, word TEXT NOT NULL)');
    memory.exec('CREATE TABLE word_forms (form TEXT NOT NULL, word_id INTEGER NOT NULL)');
    for (const [id, word] of [[120227000, '絵'], [100000000, '開'], [100000099, 'あく']]) {
      memory.prepare('INSERT INTO words (id, word) VALUES (?, ?)').run(id, word);
    }
    for (const [form, id] of forms) memory.prepare('INSERT INTO word_forms (form, word_id) VALUES (?, ?)').run(form, id);
    const result = ENTRY_RULES.formsRespectRestrictions(memory, {
      readingRestrictions: [
        { entSeq: 1202270, reading: 'え', restr: [], nokanji: false },
        { entSeq: 1202270, reading: 'が', restr: ['画'], nokanji: false },
        { entSeq: 1000000, reading: 'あく', restr: [], nokanji: false },
        { entSeq: 1000000, reading: 'アク', restr: [], nokanji: true },
        { entSeq: 1000000, reading: 'カイ', restr: [], nokanji: true },
        { entSeq: 1000000, reading: 'ひらく', restr: ['開'], nokanji: false },
      ],
    });
    memory.close();
    return result;
  };

  it('fails a reading sent to a spelling it does not read; passes kana-only words, allowed spellings and katakana sounds', () => {
    expect(run([['絵', 120227000], ['え', 120227000], ['ひらく', 100000000], ['アク', 100000000], ['カイ', 100000099], ['が', 100000099]]).count).toBe(0);
    expect(run([['が', 120227000], ['カイ', 100000000]]).examples).toEqual([
      'カイ -> 開 (JMdict 1000000: no kanji)',
      'が -> 絵 (JMdict 1202270: reads 画)',
    ]);
  });
});
