'use strict';

/**
 * The example-word score (docs/example-words.md 2): how useful a word is to learn, independent of any kanji.
 * Computed once here so the phone's queries are a plain `ORDER BY learn_rank`. Reads only the word's own
 * `usage` (the Tanaka count), JMdict tags and Waller's word level, never the breakdown eval's held-out sentences.
 *
 *   score = ln(1 + usage) + ichi1 + level bonus
 */
const WORD_SCORE = {
  /** Added when the spelling (or a kana-only word's reading) carries JMdict's `ichi1` tag. */
  ichi1: 1.5,
  /** Bonus by the word's own JLPT level (`vocab_jlpt`, 5 = N5); the N3 bonus is for the learner's next level. */
  level: { 5: 3, 4: 2, 3: 1 },
};

/** First-sense tags of words not to lead with (the same as the phone's old `exampleOrder`). */
const SHAKY_MISC = ['sens', 'derog', 'vulg', 'arch', 'obs', 'hist'];

function wordScore(word) {
  const level = WORD_SCORE.level[word.vocabJlpt] ?? 0;
  const ichi = (word.priority ?? []).includes('ichi1') ? WORD_SCORE.ichi1 : 0;
  return Math.log(1 + (word.usage ?? 0)) + ichi + level;
}

/**
 * Orders words for learning: usually-kana words last, then spellings with digits or Latin letters, then words
 * with sensitive, derogatory, vulgar, archaic, obsolete or historical first senses, and within a tier the
 * higher score, JMdict `rank`, the shorter word, `id`. Returns Map<word id, rank> with 1 first, for every word.
 */
function learnRanks(words) {
  const keyed = words.map((w) => {
    const misc = w.senses[0]?.misc ?? [];
    return {
      id: w.id,
      uk: misc.includes('uk') ? 1 : 0,
      odd: /[0-9０-９A-Za-zＡ-Ｚａ-ｚ]/.test(w.word) ? 1 : 0,
      shaky: misc.some((m) => SHAKY_MISC.includes(m)) ? 1 : 0,
      score: wordScore(w),
      rank: w.rank,
      len: Array.from(w.word).length,
    };
  });
  keyed.sort(
    (a, b) =>
      a.uk - b.uk || a.odd - b.odd || a.shaky - b.shaky || b.score - a.score || a.rank - b.rank || a.len - b.len || a.id - b.id,
  );
  return new Map(keyed.map((k, i) => [k.id, i + 1]));
}

module.exports = { WORD_SCORE, SHAKY_MISC, wordScore, learnRanks };
