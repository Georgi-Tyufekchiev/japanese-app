'use strict';

/** How many of the most common words make the core list. */
const CORE_SIZE = 1500;

/** Grammar pieces, affixes, set phrases and names are not vocabulary to study one by one. */
const NOT_CORE = /^(prt|aux|aux-v|aux-adj|cop|suf|pref|exp|n-suf|n-pref|n-pr)$/;

/**
 * The core vocabulary: the words used most in the example-sentence corpus (`usage`), one spelling per
 * dictionary entry (its most used), most common first. Returns word id -> rank (1 = most common).
 */
function buildCoreRanks(words, size = CORE_SIZE) {
  const best = new Map();
  for (const w of words) {
    if (!w.usage) continue;
    if ((w.senses[0]?.pos ?? []).some((p) => NOT_CORE.test(p))) continue;
    if (/^[ぁ-ゖ]$/.test(w.word)) continue; // a single kana is grammar, not a word to learn
    const current = best.get(w.entSeq);
    if (!current || w.usage > current.usage) best.set(w.entSeq, w);
  }
  const ranked = [...best.values()].sort((a, b) => b.usage - a.usage || a.rank - b.rank || a.id - b.id);
  return new Map(ranked.slice(0, size).map((w, i) => [w.id, i + 1]));
}

module.exports = { buildCoreRanks, CORE_SIZE };
