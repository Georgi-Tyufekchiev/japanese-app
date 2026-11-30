import {
  createEmptyCard,
  default_w,
  fsrs,
  generatorParameters,
  GenSeedStrategyWithCardId,
  Rating as FsrsRating,
  StrategyMode,
  type Card,
  type FSRS,
  type Grade,
} from 'ts-fsrs';

import { addLocalDays } from './dates';

/**
 * The scheduler for flashcards and writing reviews: FSRS (Free Spaced Repetition Scheduler, the ts-fsrs
 * implementation of FSRS-6, as in Anki). Each item keeps a memory state (stability: days until recall
 * drops to 90%; difficulty 1-10); a review updates it from the rating and the time since the last review,
 * and the next review is set for when recall is predicted to fall to the desired retention. Scheduling is
 * in whole days (no minute learning steps): Again makes the item due today, and a session shows it again
 * at the end. Intervals are fuzzed a little so items learned together drift apart; the fuzz is seeded per
 * item, so the buttons preview exactly what a rating will do. Parameters are FSRS's defaults until the
 * learner loads optimized ones (docs/fsrs-optimization.md).
 */
export type Rating = 'again' | 'hard' | 'good' | 'easy';

export const RATINGS: readonly Rating[] = ['again', 'hard', 'good', 'easy'];

/**
 * What the learner sees on the rating buttons, on the phone and in the reader. One scale, how quickly the answer
 * came (the learner's choice, 18 November 2026): wrong or nothing, right but dug for (Hard is still remembered),
 * right after a moment, right with no thinking. A card already rated today (or practice) offers only Forgot / Fine.
 */
export const RATING_LABELS: Record<Rating, string> = { again: 'Forgot', hard: 'Slow', good: 'Fine', easy: 'Instant' };

/** The grade written to review_log for flashcards: SM-2 quality, as before FSRS (Again 1, Hard 3, Good 4, Easy 5). */
export const RATING_QUALITY: Record<Rating, number> = { again: 1, hard: 3, good: 4, easy: 5 };

/** A logged flashcard grade back to a rating (anything below 3 was a lapse). */
export function ratingFromQuality(quality: number): Rating {
  if (quality < 3) return 'again';
  if (quality === 3) return 'hard';
  return quality === 4 ? 'good' : 'easy';
}

/** FSRS's grade numbers (Again 1 ... Easy 4), as the optimizer expects them. */
export const FSRS_GRADE: Record<Rating, Grade> = {
  again: FsrsRating.Again,
  hard: FsrsRating.Hard,
  good: FsrsRating.Good,
  easy: FsrsRating.Easy,
};

/** Desired retention: the predicted chance of remembering an item when it comes up. */
export const DEFAULT_RETENTION = 0.9;
export const RETENTION_RANGE = [0.8, 0.97] as const;

/** FSRS-6 has 21 parameters; the defaults were fitted on millions of Anki reviews. */
export const DEFAULT_PARAMETERS: readonly number[] = default_w;

export function isFsrsParameters(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === DEFAULT_PARAMETERS.length &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

/** What FSRS knows about an item after its reviews. `state` is ts-fsrs's State (1 learning, 2 review, 3 relearning). */
export interface CardMemory {
  stability: number;
  difficulty: number;
  state: number;
  /** Reviews so far, and how many were lapses (Again on a learned item). */
  reps: number;
  lapses: number;
  /** ISO time of the last review. */
  lastReview: string;
}

export interface SchedulerOptions {
  retention?: number;
  /** Optimized parameters; the defaults when missing. */
  parameters?: readonly number[] | null;
  /** A stable id of the item ("kanji:26085"), so its fuzz is the same in the preview and the review. */
  seed?: string;
  /**
   * Only the day's first rating moves the memory (flashcards, `flashcardScheduling`): a card asked again the same day
   * (Again brings it back at the end of the session) keeps its memory, so three misses in one sitting are one lapse,
   * not three, and a pass right after the answer was shown earns nothing. A repeat's Again makes it due again today;
   * any other rating gives the interval of the memory it already has. Not for writing: a box set by hand stamps
   * `lastReview`, and a real writing review that day must still count.
   */
  holdSameDay?: boolean;
}

export interface ScheduledReview {
  memory: CardMemory;
  /** Days until the next review; 0 after Again (due again today). */
  interval: number;
  /** Local date YYYY-MM-DD. */
  dueDate: string;
  lapsed: boolean;
}

const schedulers = new Map<string, FSRS>();

function scheduler({ retention = DEFAULT_RETENTION, parameters }: SchedulerOptions): FSRS {
  const w = parameters && isFsrsParameters(parameters) ? parameters : DEFAULT_PARAMETERS;
  const key = `${retention}|${w.join(',')}`;
  let f = schedulers.get(key);
  if (!f) {
    f = fsrs(
      generatorParameters({ request_retention: retention, w: [...w], enable_short_term: false, enable_fuzz: true }),
    ).useStrategy(StrategyMode.SEED, GenSeedStrategyWithCardId('seed'));
    schedulers.set(key, f);
  }
  return f;
}

/**
 * `date`'s local calendar day, as noon UTC on that date. ts-fsrs counts the days between two reviews by their UTC
 * dates; the app's days are the learner's own (due dates, and the optimizer, scripts/fsrs/history.js), so it is
 * given these instead of the real times.
 */
function localDay(date: Date): Date {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12));
}

/** Whether the ISO time `iso` falls on `now`'s local day (a review earlier today). */
/**
 * Whether a flashcard's memory was set by a rating on `now`'s local day. Under `holdSameDay` another rating that
 * day only says missed (back today) or not (the memory's own interval), so Hard, Good and Easy are the same.
 */
export function ratedOnDay(memory: CardMemory | null | undefined, now: Date = new Date()): boolean {
  return memory != null && isSameLocalDay(memory.lastReview, now);
}

function isSameLocalDay(iso: string, now: Date): boolean {
  return localDay(new Date(iso)).getTime() === localDay(now).getTime();
}

function toCard(memory: CardMemory | null, now: Date, seed: string): Card & { seed: string } {
  const today = localDay(now);
  if (!memory) return { ...createEmptyCard(today), seed };
  return {
    due: today,
    stability: memory.stability,
    difficulty: memory.difficulty,
    elapsed_days: 0,
    scheduled_days: 0,
    learning_steps: 0,
    reps: memory.reps,
    lapses: memory.lapses,
    state: memory.state,
    // Never after `now` (a clock change): FSRS rejects a negative time since the last review.
    last_review: new Date(Math.min(localDay(new Date(memory.lastReview)).getTime(), today.getTime())),
    seed,
  };
}

/** One review of an item (`memory` null for a new one). */
export function scheduleReview(
  memory: CardMemory | null,
  rating: Rating,
  now: Date = new Date(),
  options: SchedulerOptions = {},
): ScheduledReview {
  if (options.holdSameDay && memory && isSameLocalDay(memory.lastReview, now)) {
    const interval = rating === 'again' ? 0 : intervalForStability(memory.stability, options);
    return { memory, interval, dueDate: addLocalDays(now, interval), lapsed: rating === 'again' };
  }
  // The seed (id + reps) picks the fuzz; "_" keeps the reps count from merging into the id.
  const card = toCard(memory, now, `${options.seed ?? ''}_`);
  const { card: next } = scheduler(options).next(card, localDay(now), FSRS_GRADE[rating]);
  const interval = rating === 'again' ? 0 : Math.max(1, next.scheduled_days);
  return {
    memory: {
      stability: next.stability,
      difficulty: next.difficulty,
      state: next.state,
      reps: next.reps,
      lapses: next.lapses,
      lastReview: now.toISOString(),
    },
    interval,
    dueDate: addLocalDays(now, interval),
    lapsed: rating === 'again',
  };
}

/** Days until the next review of a memory with this stability (at least 1), without fuzz. */
export function intervalForStability(stability: number, options: SchedulerOptions = {}): number {
  return Math.max(1, scheduler(options).next_interval(stability, 0));
}

/** The predicted chance (0-1) of recalling an item now; 0 for one never reviewed. */
export function retrievability(memory: CardMemory | null, now: Date = new Date(), options: SchedulerOptions = {}): number {
  if (!memory) return 0;
  return scheduler(options).get_retrievability(toCard(memory, now, ''), localDay(now), false);
}

/** Days each button would give, for labels like "Good · 3d" (Again: 0, back later today). */
export function previewIntervals(
  memory: CardMemory | null,
  now: Date = new Date(),
  options: SchedulerOptions = {},
): Record<Rating, number> {
  return {
    again: 0,
    hard: scheduleReview(memory, 'hard', now, options).interval,
    good: scheduleReview(memory, 'good', now, options).interval,
    easy: scheduleReview(memory, 'easy', now, options).interval,
  };
}

/** An item's memory rebuilt from its logged reviews, oldest first (null when it has none). */
export function replayReviews(
  reviews: readonly { rating: Rating; reviewedAt: string }[],
  options: SchedulerOptions = {},
): ScheduledReview | null {
  let last: ScheduledReview | null = null;
  for (const review of reviews) {
    last = scheduleReview(last?.memory ?? null, review.rating, new Date(review.reviewedAt), options);
  }
  return last;
}
