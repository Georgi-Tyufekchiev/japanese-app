import { createEmptyCard, fsrs, generatorParameters, Rating as FsrsRating, type Card, type FSRS, type Grade } from 'ts-fsrs';

import { addLocalDays } from './dates';

/**
 * Flashcard scheduler: FSRS (Free Spaced Repetition Scheduler, the ts-fsrs implementation of FSRS-6, as in
 * Anki). Each card keeps a memory state (stability: days until recall drops to 90%; difficulty 1-10); a
 * review updates it from the rating and the time since the last review, and the next review is set for
 * when recall is predicted to fall to the desired retention. Scheduling is in whole days (no minute
 * learning steps): Again makes the card due today, and the session shows it again at the end.
 */
export type Rating = 'again' | 'hard' | 'good' | 'easy';

export const RATINGS: readonly Rating[] = ['again', 'hard', 'good', 'easy'];

/** The grade written to review_log: SM-2 quality, as before FSRS (Again 1, Hard 3, Good 4, Easy 5). */
export const RATING_QUALITY: Record<Rating, number> = { again: 1, hard: 3, good: 4, easy: 5 };

/** A logged grade back to a rating (anything below 3 was a lapse). */
export function ratingFromQuality(quality: number): Rating {
  if (quality < 3) return 'again';
  if (quality === 3) return 'hard';
  return quality === 4 ? 'good' : 'easy';
}

const GRADES: Record<Rating, Grade> = {
  again: FsrsRating.Again,
  hard: FsrsRating.Hard,
  good: FsrsRating.Good,
  easy: FsrsRating.Easy,
};

/** Desired retention: the predicted chance of remembering a card when it comes up. */
export const DEFAULT_RETENTION = 0.9;
export const RETENTION_RANGE = [0.8, 0.97] as const;

/** What FSRS knows about a card after its reviews. `state` is ts-fsrs's State (1 learning, 2 review, 3 relearning). */
export interface CardMemory {
  stability: number;
  difficulty: number;
  state: number;
  /** Reviews so far, and how many were lapses (Again on a learned card). */
  reps: number;
  lapses: number;
  /** ISO time of the last review. */
  lastReview: string;
}

export interface ScheduledReview {
  memory: CardMemory;
  /** Days until the next review; 0 after Again (due again today). */
  interval: number;
  /** Local date YYYY-MM-DD. */
  dueDate: string;
  lapsed: boolean;
}

const schedulers = new Map<number, FSRS>();

/** Default FSRS-6 parameters, whole-day scheduling, no fuzz (so the buttons show exactly what happens). */
function scheduler(retention: number): FSRS {
  let f = schedulers.get(retention);
  if (!f) {
    f = fsrs(generatorParameters({ request_retention: retention, enable_short_term: false, enable_fuzz: false }));
    schedulers.set(retention, f);
  }
  return f;
}

function toCard(memory: CardMemory | null, now: Date): Card {
  if (!memory) return createEmptyCard(now);
  return {
    due: now,
    stability: memory.stability,
    difficulty: memory.difficulty,
    elapsed_days: 0,
    scheduled_days: 0,
    learning_steps: 0,
    reps: memory.reps,
    lapses: memory.lapses,
    state: memory.state,
    // Never after `now` (a clock change): FSRS rejects a negative time since the last review.
    last_review: new Date(Math.min(new Date(memory.lastReview).getTime(), now.getTime())),
  };
}

/** One review of a card (`memory` null for a new card). */
export function scheduleReview(
  memory: CardMemory | null,
  rating: Rating,
  now: Date = new Date(),
  retention: number = DEFAULT_RETENTION,
): ScheduledReview {
  const { card } = scheduler(retention).next(toCard(memory, now), now, GRADES[rating]);
  const interval = rating === 'again' ? 0 : Math.max(1, card.scheduled_days);
  return {
    memory: {
      stability: card.stability,
      difficulty: card.difficulty,
      state: card.state,
      reps: card.reps,
      lapses: card.lapses,
      lastReview: now.toISOString(),
    },
    interval,
    dueDate: addLocalDays(now, interval),
    lapsed: rating === 'again',
  };
}

/** Days until the next review of a memory with this stability, at the desired retention (at least 1). */
export function intervalForStability(stability: number, retention: number = DEFAULT_RETENTION): number {
  return Math.max(1, scheduler(retention).next_interval(stability, 0));
}

/** Days each button would give, for labels like "Good · 3d" (Again: 0, back later today). */
export function previewIntervals(
  memory: CardMemory | null,
  now: Date = new Date(),
  retention: number = DEFAULT_RETENTION,
): Record<Rating, number> {
  return {
    again: 0,
    hard: scheduleReview(memory, 'hard', now, retention).interval,
    good: scheduleReview(memory, 'good', now, retention).interval,
    easy: scheduleReview(memory, 'easy', now, retention).interval,
  };
}

/** A card's memory rebuilt from its logged reviews, oldest first (null when it has none). */
export function replayReviews(
  reviews: readonly { quality: number; reviewedAt: string }[],
  retention: number = DEFAULT_RETENTION,
): ScheduledReview | null {
  let last: ScheduledReview | null = null;
  for (const review of reviews) {
    last = scheduleReview(last?.memory ?? null, ratingFromQuality(review.quality), new Date(review.reviewedAt), retention);
  }
  return last;
}
