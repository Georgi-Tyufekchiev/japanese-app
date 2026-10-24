/**
 * Flashcard scheduler: SM-2's ease factor with Anki-style intervals, so the four buttons always mean
 * four different things.
 *
 * The buttons map to SM-2 quality grades the way Anki does: Again = 1 (forgotten), Hard = 3, Good = 4,
 * Easy = 5; below 3 is a lapse, so a 1-2-3-4 mapping would make "Hard" reset the card. The grade moves
 * the ease factor as in SM-2. Intervals: a new or forgotten card gets Hard 1 / Good 2 / Easy 4 days; after
 * that Hard ≈ last interval × 1.2, Good ≈ × ease, Easy ≈ × ease × 1.3, always at least a day apart.
 * Again is due again today: the session shows the card once more at the end.
 */
export type Rating = 'again' | 'hard' | 'good' | 'easy';

export const RATINGS: readonly Rating[] = ['again', 'hard', 'good', 'easy'];

export const RATING_QUALITY: Record<Rating, number> = { again: 1, hard: 3, good: 4, easy: 5 };

export const MIN_EASE_FACTOR = 1.3;
export const INITIAL_EASE_FACTOR = 2.5;
/** Days until the next review of a new (or just forgotten) card, per button. */
export const FIRST_INTERVALS = { hard: 1, good: 2, easy: 4 } as const;
/** Growth of the last interval on Hard, and Easy's bonus on top of the ease factor. */
export const HARD_FACTOR = 1.2;
export const EASY_BONUS = 1.3;

export interface Sm2State {
  /** Consecutive successful reviews. */
  repetition: number;
  /** Days until the next review (0: due again today, after a lapse). */
  interval: number;
  easeFactor: number;
}

export const NEW_CARD: Sm2State = { repetition: 0, interval: 0, easeFactor: INITIAL_EASE_FACTOR };

/** Applies one review. A lapse restarts the card: due again today, then the first intervals. */
export function reviewSm2(state: Sm2State, rating: Rating): Sm2State & { lapsed: boolean } {
  const q = RATING_QUALITY[rating];
  const easeFactor = Math.max(
    MIN_EASE_FACTOR,
    Math.round((state.easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))) * 1000) / 1000,
  );
  if (rating === 'again') return { repetition: 0, interval: 0, easeFactor, lapsed: true };
  const repetition = state.repetition + 1;
  if (state.repetition === 0) return { repetition, interval: FIRST_INTERVALS[rating], easeFactor, lapsed: false };
  // Each button at least a day beyond the one before it, so they never collapse onto one interval.
  const last = Math.max(1, state.interval);
  const hard = Math.max(last + 1, Math.round(last * HARD_FACTOR));
  const good = Math.max(hard + 1, Math.round(last * easeFactor));
  const easy = Math.max(good + 1, Math.round(last * easeFactor * EASY_BONUS));
  return { repetition, interval: { hard, good, easy }[rating], easeFactor, lapsed: false };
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

/** Short interval label: today, 1d, 6d, 3w, 4mo, 1.2y. */
export function formatInterval(days: number): string {
  if (days === 0) return 'today';
  if (days < 14) return `${days}d`;
  if (days < 60) return `${Math.round(days / 7)}w`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${Math.round((days / 365) * 10) / 10}y`;
}
