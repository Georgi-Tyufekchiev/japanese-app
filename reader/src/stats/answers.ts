import { calibrationVerdict, type Calibration } from '@/services/srs/calibration';
import { addLocalDays } from '@/services/srs/dates';
import type { Word } from '@/types/kanji';

import { shareAfterLearning, type Coverage } from './coverage';

/**
 * The three plain answers on top of Stats (docs/pc-redesign.md 3 and 5, P7): how much of what I watch do I know, is
 * it sticking, am I keeping up. Pure: the figures the page already loads in, the sentences' parts out, so every state
 * (nothing watched, no reviews yet) is decided here and pinned by a test. The page only lays them out.
 */

/** How many words the first answer lists: the ones that would add the most. */
export const NEXT_WORDS = 10;
/** The window "am I keeping up" looks at, in days (today included). */
export const KEEPING_UP_DAYS = 14;
/** Days with reviews out of 14 for a plain yes, and for "partly". */
export const KEEPING_UP_YES = 10;
export const KEEPING_UP_PARTLY = 5;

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

/** The kinds the second answer may speak for, word cards first. */
export const STICKING_ORDER = ['word', 'kanji', 'writing', 'production'] as const;
export type StickingKind = (typeof STICKING_ORDER)[number];

export interface StickingAnswer {
  kind: StickingKind;
  /** The share really remembered and the share the schedule expected, 0-1. */
  remembered: number;
  expected: number;
  /** Reviews it is over (the last 90 days, practice left out). */
  counted: number;
  /** 'close' and 'cautious' are a yes; 'optimistic' (remembering less than expected) is not. */
  verdict: 'close' | 'optimistic' | 'cautious';
  /** The other kinds that have enough reviews to say, for the line beneath. */
  others: { kind: StickingKind; remembered: number; expected: number }[];
}

/**
 * Word cards when they have `minimum` reviews to look at, else the first kind that has; null when none does yet.
 * `Calibration.actual` and `predicted` are the numbers Stats' schedule section shows.
 */
export function stickingAnswer(
  calibration: Record<StickingKind, Calibration>,
  minimum: number,
): StickingAnswer | null {
  const ready = STICKING_ORDER.flatMap((kind) => {
    const c = calibration[kind];
    const verdict = calibrationVerdict(c, minimum);
    return verdict && c.actual !== null && c.predicted !== null
      ? [{ kind, remembered: c.actual, expected: c.predicted, counted: c.counted, verdict }]
      : [];
  });
  if (ready.length === 0) return null;
  const [first, ...rest] = ready;
  return { ...first, others: rest.map(({ kind, remembered, expected }) => ({ kind, remembered, expected })) };
}

export interface KeepingUpAnswer {
  /** In how many of the last 14 days (today included) there was a review, practice counted as the streak does. */
  days: number;
  of: number;
  verdict: 'yes' | 'partly' | 'no' | 'none';
  /** Reviews still to do today (due and new, all queues), and what they take. */
  leftToday: number;
  minutesToday: number;
  streak: number;
  /** The already-scheduled next days: reviews a day, lowest to highest, and the minutes a day on average (null untimed). */
  ahead: { min: number; max: number; minutesPerDay: number | null } | null;
}

export function keepingUpAnswer(input: {
  /** Reviews per local day (YYYY-MM-DD); only the last 14 days count. */
  reviewsByDay: Map<string, number>;
  now: Date;
  leftToday: number;
  minutesToday: number;
  streak: number;
  forecast: { date: string; cards: number; writing: number }[];
  /** `forecastMinutes` of the same forecast: null while no review has been timed. */
  forecastMinutes: { date: string; minutes: number }[] | null;
}): KeepingUpAnswer {
  const { reviewsByDay, now, forecast } = input;
  let days = 0;
  for (let i = 0; i < KEEPING_UP_DAYS; i++) if ((reviewsByDay.get(addLocalDays(now, -i)) ?? 0) > 0) days += 1;
  const everReviewed = [...reviewsByDay.values()].some((n) => n > 0);
  const verdict = !everReviewed ? 'none' : days >= KEEPING_UP_YES ? 'yes' : days >= KEEPING_UP_PARTLY ? 'partly' : 'no';
  const counts = forecast.map((d) => d.cards + d.writing);
  const total = counts.reduce((a, b) => a + b, 0);
  const ahead =
    counts.length === 0 || total === 0
      ? null
      : {
          min: Math.min(...counts),
          max: Math.max(...counts),
          minutesPerDay: input.forecastMinutes
            ? input.forecastMinutes.reduce((sum, d) => sum + d.minutes, 0) / input.forecastMinutes.length
            : null,
        };
  return { days, of: KEEPING_UP_DAYS, verdict, leftToday: input.leftToday, minutesToday: input.minutesToday, streak: input.streak, ahead };
}

/** "5%" from a 0-1 share. */
export const percentOf = (share: number): string => `${Math.round(share * 100)}%`;

/** "about 2 min" / "under a minute": minutes a day, rounded the way a person says them. */
export function minutesPhrase(minutes: number): string {
  if (minutes < 0.5) return 'under a minute';
  return `about ${Math.max(1, Math.round(minutes))} min`;
}
