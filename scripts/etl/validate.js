'use strict';

/**
 * The build's last gate: the hard invariants of scripts/etl/qualityChecks.js over the written dictionary. A build that
 * breaks one throws before dict.db is replaced and before dict-version.json is bumped (scripts/seed-kanji.js).
 * The budgets (counts that may only go down) are the invariant test's (dictInvariants.integration.test.js).
 */

const { KANA_SPELLING_INDEX, readingFits } = require('./jmdict');
const { INVARIANTS, runChecks } = require('./qualityChecks');

/**
 * Rules that need the parsed JMdict entries as well as the database (`(db, entries) => { count, examples }`), run
 * only when `entries` is passed (`{ commonKanaReadings, readingRestrictions }`, from jmdict.js: `{ entSeq, reading }`
 * of every entry whose kana reading JMdict marks common; `{ entSeq, reading, restr, nokanji }` of every restricted
 * reading).
 */
const ENTRY_RULES = {
  /**
   * An entry whose reading is marked common and which has no common kanji spelling among the words must have a common
   * word (its kana one): otherwise drills, kanji pages and automatic flashcards skip a word everybody uses (いけない).
   */
  commonReadingKept(db, { commonKanaReadings }) {
    // Some row of the entry common (a common kanji spelling counts: the entry is then fine as it is).
    const stored = new Map();
    for (const r of db.prepare('SELECT id / 100 AS seq, MAX(common) AS common FROM words GROUP BY id / 100').all()) {
      stored.set(r.seq, r.common === 1);
    }
    const missing = [];
    for (const { entSeq, reading } of commonKanaReadings) {
      if (stored.get(entSeq)) continue;
      missing.push(`${reading} (JMdict ${entSeq}, ${stored.has(entSeq) ? 'stored as less common' : 'not stored'})`);
    }
    return { count: missing.length, examples: missing.slice(0, 20) };
  },

  /**
   * No word_forms row maps a reading to a word whose spelling JMdict's re_restr / re_nokanji keeps it from (が -> 絵:
   * が reads only 画): the breakdown would offer the word for the reading. A kana-only word may stand for any reading,
   * and a reading for a spelling that a reading of the same sound reads (ダメ, re_nokanji, is だめ, which reads 駄目).
   */
  formsRespectRestrictions(db, { readingRestrictions = [] }) {
    const rules = new Map();
    const byEntry = new Map();
    for (const r of readingRestrictions) {
      rules.set(`${r.entSeq}:${r.reading}`, r);
      byEntry.set(r.entSeq, [...(byEntry.get(r.entSeq) ?? []), r]);
    }
    const spelling = new Map(db.prepare('SELECT id, word FROM words').all().map((w) => [w.id, w.word]));
    const wrong = [];
    for (const { form, word_id: id } of db.prepare('SELECT form, word_id FROM word_forms ORDER BY word_id, form').all()) {
      if (id % 100 === KANA_SPELLING_INDEX) continue;
      const rule = rules.get(`${Math.floor(id / 100)}:${form}`);
      const word = spelling.get(id);
      if (!rule || word === undefined || word === form) continue;
      if (!readingFits(byEntry.get(rule.entSeq), form, word)) {
        wrong.push(`${form} -> ${word} (JMdict ${rule.entSeq}: ${rule.nokanji ? 'no kanji' : `reads ${rule.restr.join('/')}`})`);
      }
    }
    return { count: wrong.length, examples: wrong.slice(0, 20) };
  },
};

/**
 * Runs every hard invariant on `db` (node:sqlite-like: `prepare(sql).all() / .get()`); throws an Error listing each
 * one that fails with its examples. `entries` (parsed JMdict) also runs ENTRY_RULES. Returns the checks run.
 */
function validateDictionary(db, entries) {
  const results = runChecks(db, INVARIANTS);
  if (entries) {
    for (const [name, rule] of Object.entries(ENTRY_RULES)) results[name] = rule(db, entries);
  }
  const failed = Object.entries(results).filter(([, r]) => r.count > 0);
  if (failed.length) {
    const lines = failed.map(
      ([name, r]) => `  ${name}: ${r.count}${r.examples.length ? `\n    ${r.examples.join('\n    ')}` : ''}`,
    );
    throw new Error(`Dictionary checks failed (${failed.length} of ${Object.keys(results).length}):\n${lines.join('\n')}`);
  }
  return Object.keys(results);
}

/**
 * Words whose N5 level a build should be looked at for: the everyday word of a kana row, and the homograph that must not
 * take its level (the kana rows are settled in data/tanosReviewed.json). They only warn.
 */
const N5_REVIEW = {
  must: [
    [126049000, '鍵'],
    [137561000, '成る'],
    [159735000, '段々'],
    [120761000, '掛ける'],
    [120759000, '掛かる'],
    [282069099, 'いい'],
    [160582000, '良い'],
    [100042099, 'あの (that)'],
    [101319099, 'より'],
    [104261099, 'キロ'],
    [123741000, '橋'],
    [147641000, '箸'],
    [160726000, '履く'],
    [151267000, '勉強'],
    [130362000, '散歩'],
    [226149099, 'おじさん'],
  ],
  mustNot: [
    [163296099, 'かぎ (hook)'],
    [213826099, 'なる (archaic)'],
    [254618099, 'だんだん (thank you)'],
  ],
};

/** One "review: …" line for every word of N5_REVIEW that is not as expected. */
function levelWarnings(db) {
  const level = db.prepare('SELECT vocab_jlpt FROM words WHERE id = ?');
  const isN5 = (id) => level.get(id)?.vocab_jlpt === 5;
  return [
    ...N5_REVIEW.must.filter(([id]) => !isN5(id)).map(([id, word]) => `review: ${id} ${word} is expected to be N5`),
    ...N5_REVIEW.mustNot.filter(([id]) => isN5(id)).map(([id, word]) => `review: ${id} ${word} should not take N5 from a homograph`),
  ];
}

/** validateDictionary on a database file, opened read-only; `levelWarnings` are printed, never failures. */
function validateDictionaryFile(file, entries) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    for (const warning of levelWarnings(db)) console.warn(`    ${warning}`);
    return validateDictionary(db, entries);
  } finally {
    db.close();
  }
}

module.exports = { validateDictionary, validateDictionaryFile, levelWarnings, ENTRY_RULES };
