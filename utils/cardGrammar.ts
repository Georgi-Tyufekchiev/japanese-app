import type { Sense } from '@/types/kanji';
import { courseOrder, getPattern, type GrammarPattern } from '@/utils/grammarPatterns';
import { usuallyKana } from '@/utils/grammarNotes';
import { stripRuby } from '@/utils/ruby';

/**
 * The one grammar line a word card's back shows (docs/rules.md 7): the pattern the word belongs to and the point or
 * note of its refresher that matters most for that word. The line is always one already in the refresher
 * (utils/grammarRefreshers.ts), never written here, so it stays backed by the learner's sources and keeps its furigana.
 */
export interface CardGrammar {
  pattern: GrammarPattern;
  /** A point or note of the pattern, in ruby bracket syntax. */
  line: string;
}

/**
 * Words whose most useful line is not the one found by itself: the pairs the learner mixes up. Keyed by spelling, or
 * by reading for a word usually written in kana; `line` must be one of the pattern's points or notes (a test holds it).
 */
const CHOSEN: Record<string, { pattern: string; line: string }> = {
  // たくさん is an amount (たくさんある), よく a degree (よく分かる): the same line on all three cards.
  ...Object.fromEntries(
    ['たくさん', '沢山', 'よく', '良く', '能く', '分かる', 'わかる', '解る', '判る'].map((key) => [
      key,
      { pattern: 'yoku-zenzen', line: 'たくさん is an amount (お金[かね]がたくさんある); with 分[わ]かる the degree is よく' },
    ]),
  ),
};

/** The words a pattern names (`detect.words`), first in course order, so a word shared by two finds the earlier lesson. */
let byWord: Map<string, GrammarPattern> | null = null;
function patternsByWord(): Map<string, GrammarPattern> {
  if (byWord) return byWord;
  byWord = new Map();
  for (const pattern of courseOrder()) {
    for (const word of pattern.detect.words ?? []) if (!byWord.has(word)) byWord.set(word, pattern);
  }
  return byWord;
}

/** The first point, then note, that names the word; the first point when none does. */
function lineFor(pattern: GrammarPattern, forms: readonly string[]): string | undefined {
  const lines = [...pattern.points, ...pattern.notes];
  return lines.find((line) => forms.some((form) => stripRuby(line).includes(form))) ?? lines[0];
}

/**
 * The grammar line for a word card, or null when the word belongs to no pattern. A reading counts only for a word
 * written in kana (or usually so): 欲 is read よく but is not the adverb.
 */
export function cardGrammar(word: { word: string; reading: string; senses: Sense[]; spellings?: string[] }): CardGrammar | null {
  const keys = [word.word, ...(word.spellings ?? [])];
  if (word.word === word.reading || usuallyKana(word.senses)) keys.push(word.reading);
  for (const key of keys) {
    const chosen = CHOSEN[key];
    const pattern = chosen ? getPattern(chosen.pattern) : undefined;
    if (chosen && pattern) return { pattern, line: chosen.line };
  }
  for (const key of keys) {
    const pattern = patternsByWord().get(key);
    const line = pattern ? lineFor(pattern, keys) : undefined;
    if (pattern && line) return { pattern, line };
  }
  return null;
}

/** For tests: the hand-picked lines. */
export const CHOSEN_CARD_LINES = CHOSEN;
