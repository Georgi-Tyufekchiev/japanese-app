/**
 * SuperMemo-2 flashcard scheduler.
 *
 * The four buttons map to SM-2 quality grades the way Anki does: Again = 1 (forgotten), Hard = 3,
 * Good = 4, Easy = 5. In SM-2 any grade below 3 is a lapse, so a 1-2-3-4 mapping would make "Hard"
 * reset the card.
 */
export type Rating = 'again' | 'hard' | 'good' | 'easy';

export const RATINGS: readonly Rating[] = ['again', 'hard', 'good', 'easy'];

export const RATING_QUALITY: Record<Rating, number> = { again: 1, hard: 3, good: 4, easy: 5 };

export const MIN_EASE_FACTOR = 1.3;
export const INITIAL_EASE_FACTOR = 2.5;
/** Days until the second review when a new card is rated Easy. */
export const EASY_FIRST_INTERVAL = 4;

export interface Sm2State {
  /** Consecutive successful reviews. */
  repetition: number;
  /** Days until the next review. */
  interval: number;
  easeFactor: number;
}

export const NEW_CARD: Sm2State = { repetition: 0, interval: 0, easeFactor: INITIAL_EASE_FACTOR };

/** Applies one review. A lapse restarts the card at a 1-day interval. */
export function reviewSm2(state: Sm2State, rating: Rating): Sm2State & { lapsed: boolean } {
  const q = RATING_QUALITY[rating];
  const easeFactor = Math.max(
    MIN_EASE_FACTOR,
    Math.round((state.easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))) * 1000) / 1000,
  );
  if (q < 3) return { repetition: 0, interval: 1, easeFactor, lapsed: true };
  const repetition = state.repetition + 1;
  let interval: number;
  if (repetition === 1) {
    // Plain SM-2 gives every first success 1 day; like Anki, "Easy" skips ahead.
    interval = rating === 'easy' ? EASY_FIRST_INTERVAL : 1;
  } else if (repetition === 2) {
    // SM-2's fixed 6 days, or more when the first interval was already longer (an Easy start).
    interval = Math.max(6, Math.round(state.interval * easeFactor));
  } else {
    interval = Math.round(state.interval * easeFactor);
  }
  return { repetition, interval: Math.max(1, interval), easeFactor, lapsed: false };
}

/** Interval each button would give, for labels like "Good · 6d". */
export function previewIntervals(state: Sm2State): Record<Rating, number> {
  return {
    again: reviewSm2(state, 'again').interval,
    hard: reviewSm2(state, 'hard').interval,
    good: reviewSm2(state, 'good').interval,
    easy: reviewSm2(state, 'easy').interval,
  };
}

/** Local calendar date as YYYY-MM-DD (due dates are whole days in the learner's time zone). */
export function localDateString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The local date `days` after `date`. */
export function addLocalDays(date: Date, days: number): string {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
  return localDateString(next);
}

/** Short interval label: 1d, 6d, 3w, 4mo, 1.2y. */
export function formatInterval(days: number): string {
  if (days < 14) return `${days}d`;
  if (days < 60) return `${Math.round(days / 7)}w`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${Math.round((days / 365) * 10) / 10}y`;
}
