import type { Word } from '@/types/kanji';

import { shareAfterLearning, type Coverage } from './coverage';

/**
 * The three plain answers on top of Stats (docs/pc-redesign.md 3 and 5, P7): how much of what I watch do I know, is
 * it sticking, am I keeping up. Pure: the figures the page already loads in, the sentences' parts out, so every state
 * (nothing watched, no reviews yet) is decided here and pinned by a test. The page only lays them out.
 */

/** How many words the first answer lists: the ones that would add the most. */
export const NEXT_WORDS = 10;

export interface KnowAnswer {
  /** The known share of what came up in the videos and songs, now, 0-1. */
  now: number;
  /** The share once the listed words are known too. */
  withNext: number;
  /** Word occurrences counted (a word met five times counts five). */
  total: number;
  /** The unknown words that would add the most, most first (at most NEXT_WORDS). */
  next: { word: Word; lines: number }[];
}

/** Null while nothing was watched (no words came up yet). */
export function knowAnswer(coverage: Coverage, topWords: { word: Word; lines: number }[]): KnowAnswer | null {
  if (coverage.share === null) return null;
  const next = topWords.slice(0, NEXT_WORDS).map(({ word, lines }) => ({ word, lines }));
  return {
    now: coverage.share,
    withNext: shareAfterLearning(coverage, next.length) ?? coverage.share,
    total: coverage.lines,
    next,
  };
}

// The other two answers are shared with the phone's Stats (docs/stats.md); re-exported so the reader imports from here.
export {
  KEEPING_UP_DAYS,
  KEEPING_UP_PARTLY,
  KEEPING_UP_YES,
  keepingUpAnswer,
  minutesPhrase,
  percentOf,
  STICKING_ORDER,
  stickingAnswer,
  type KeepingUpAnswer,
  type StickingAnswer,
  type StickingKind,
} from '@/utils/statsAnswers';
