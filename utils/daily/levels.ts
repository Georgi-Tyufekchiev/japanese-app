import type { DailyLevel } from '@/types/daily';
import { katakanaToHiragana } from '@/utils/kana';

/**
 * The pools of the daily games per level and the Auto level (docs/daily-games.md 2, 2.1). Pure: the rows come from
 * services/db/dailyPools.ts.
 */

/** Parts of speech (JMdict codes) that make poor answers or word-list entries: particles, auxiliaries, the copula, conjunctions. */
export const FUNCTION_POS: ReadonlySet<string> = new Set(['prt', 'aux', 'aux-v', 'aux-adj', 'cop', 'conj']);

/** N5 first: the order Auto walks the levels in. */
export const DAILY_LEVELS: readonly DailyLevel[] = [5, 4, 3, 2, 1];

/** JMdict's "common" includes 公子, 中京, 一女: a word needs this many corpus sentences to be in a pool. */
export const MIN_USAGE = 3;

/**
 * Kana-only words have no JLPT estimate; they join by their place in the core vocabulary (`core_rank`, 1–1500):
 * the 500 most used at N5, 1,000 at N4, all of the core from N3, and every common kana word with the usage floor at N1.
 * Words usually written in kana (`uk`) can also join this way, since the learner never sees their kanji (きれい, 綺麗).
 */
const KANA_CORE_LIMIT: Record<DailyLevel, number> = { 5: 500, 4: 1000, 3: 1500, 2: 1500, 1: Infinity };

/** Auto: the lowest level where the learner knows (or is learning) under this share of the level's core words. */
export const AUTO_THRESHOLD = 0.7;
/** The level's core words for Auto: its most used words at exactly that level. */
export const AUTO_SAMPLE = 150;

/** A common word as the daily games see it (one row of `words`, with its senses summarised). */
export interface DailyWord {
  id: number;
  word: string;
  /** Hiragana (katakana for katakana-only words). */
  reading: string;
  /** The hardest kanji's level; null for kana-only words and words with kanji outside the JLPT lists. */
  jlpt: number | null;
  usage: number;
  coreRank: number | null;
  conjugation: string | null;
  /** Every part of speech of every sense (JMdict codes: n, v5r, vt, exp, ...). */
  pos: string[];
  /** The first sense's parts of speech: what the word mainly is. */
  firstPos: string[];
  /** The first sense's misc tags (uk, ...). */
  misc: string[];
  /** The first gloss, for the word lists after a game. */
  gloss: string;
}

/** A JLPT kanji as the daily games see it. */
export interface DailyKanji {
  id: number;
  literal: string;
  jlpt: number;
  /** Katakana. */
  onyomi: string[];
  /** Hiragana, '.' before okurigana, '-' for prefixes and suffixes. */
  kunyomi: string[];
  meanings: string[];
  /** The parts as drawn (KanjiVG's elements, at every depth: 氵, 亻, 刂), the kanji itself included. */
  parts: string[];
}

interface ComponentNode {
  element?: string;
  children?: ComponentNode[];
}

/** Every element of a kanji's KanjiVG component tree, at every depth, with the kanji itself, by code point. */
export function drawnParts(literal: string, components: readonly ComponentNode[]): string[] {
  const parts = new Set([literal]);
  const walk = (nodes: readonly ComponentNode[]) => {
    for (const node of nodes) {
      if (node.element) parts.add(node.element);
      walk(node.children ?? []);
    }
  };
  walk(components);
  return [...parts].sort();
}

/** Word ids ending in 99 are kana-only entries (no kanji spelling). */
export const isKanaOnly = (word: Pick<DailyWord, 'id'>): boolean => word.id % 100 === 99;

/** Usually written in kana (JMdict `uk` on the first sense), so the apps show it in kana. Same rule as `usuallyKana`. */
export const isUsuallyKana = (word: Pick<DailyWord, 'misc'>): boolean => word.misc.includes('uk');

/** An expression (事にする), not a word. */
export const isExpression = (word: Pick<DailyWord, 'pos'>): boolean => word.pos.includes('exp');

/** Only ever a prefix, suffix or counter (時半, 的): a fragment, not a word on its own. */
export const isFragment = (word: Pick<DailyWord, 'pos'>): boolean =>
  word.pos.length > 0 && word.pos.every((p) => p === 'suf' || p === 'pref' || p === 'ctr');

/** At the level or easier (JLPT numbers run backwards: N5 is 5). */
export const withinLevel = (jlpt: number | null, level: DailyLevel): boolean => jlpt !== null && jlpt >= level;

/** In the word pool of a level (2.1): common, used in the corpus, not a fragment, at the level or easier. */
export function inWordPool(word: DailyWord, level: DailyLevel): boolean {
  if (word.usage < MIN_USAGE || isFragment(word)) return false;
  const byCore = word.coreRank !== null ? word.coreRank <= KANA_CORE_LIMIT[level] : level === 1;
  if (isKanaOnly(word)) return byCore;
  return withinLevel(word.jlpt, level) || (isUsuallyKana(word) && byCore);
}

/** In the pool of the kanji-based games (Nakama, Wadō, Hive): written with kanji as the apps show it, not an expression. */
export function inKanjiGamePool(word: DailyWord, level: DailyLevel): boolean {
  return inWordPool(word, level) && !isKanaOnly(word) && !isUsuallyKana(word) && !isExpression(word);
}

export interface LevelKnowledge {
  level: DailyLevel;
  /** Core words known or being learned. */
  known: number;
  total: number;
}

/**
 * Auto (2): the lowest level (from N5) where the learner knows or is learning under 70% of the core words; N1 once
 * every level is above that.
 */
export function chooseAutoLevel(levels: readonly LevelKnowledge[]): DailyLevel {
  for (const level of DAILY_LEVELS) {
    const row = levels.find((l) => l.level === level);
    if (!row || row.total === 0 || row.known / row.total < AUTO_THRESHOLD) return level;
  }
  return 1;
}

const KANJI = /[㐀-鿿豈-﫿]/;
const KANA = /^[ぁ-ゖゝゞァ-ヺー-ヾ]$/;

/** A kanji (CJK ideograph) character. */
export const isKanjiChar = (ch: string): boolean => KANJI.test(ch);
/** A hiragana or katakana character (ー included). */
export const isKanaChar = (ch: string): boolean => KANA.test(ch);

/** The distinct kanji of a spelling, in order. */
export function kanjiOf(text: string): string[] {
  return [...new Set([...text].filter(isKanjiChar))];
}

/** Hiragana for comparing readings (katakana folded). */
export const foldKana = katakanaToHiragana;

/** あいうえお order by reading (code point order of the hiragana), then spelling, then id. */
export function byReading<T extends { reading: string; word: string; id: number }>(a: T, b: T): number {
  const ra = foldKana(a.reading);
  const rb = foldKana(b.reading);
  if (ra !== rb) return ra < rb ? -1 : 1;
  if (a.word !== b.word) return a.word < b.word ? -1 : 1;
  return a.id - b.id;
}
