import { LEITNER_INTERVAL_DAYS, type LeitnerBox } from '@/types/kanji';

import { addLocalDays } from './dates';
import { intervalForStability, scheduleReview, type CardMemory, type Rating, type SchedulerOptions } from './fsrs';

/**
 * Writing reviews are scheduled with FSRS, like flashcards: a pass is Good (Hard when the outline or the
 * stroke replay helped, or the learner marked a slip), a fail is Again, and a failed kanji comes back the next day. Practice rounds are
 * reviews too (FSRS credits an early pass only a little). The five boxes
 * are labels for how long the kanji is likely remembered (its FSRS stability), not a timetable.
 */

/** Stability (days) at which each box starts (LEITNER_RANGE in types/kanji.ts describes them). */
export const BOX_FROM_STABILITY: Record<Exclude<LeitnerBox, 1>, number> = { 2: 2, 3: 7, 4: 21, 5: 60 };

/** A stability typical of each box, for a manual box change or a practice miss (it maps back to that box). */
const BOX_TYPICAL_STABILITY: Record<LeitnerBox, number> = { 1: 1, 2: 4, 3: 12, 4: 35, 5: 90 };

export function boxForStability(stability: number): LeitnerBox {
  if (stability >= BOX_FROM_STABILITY[5]) return 5;
  if (stability >= BOX_FROM_STABILITY[4]) return 4;
  if (stability >= BOX_FROM_STABILITY[3]) return 3;
  if (stability >= BOX_FROM_STABILITY[2]) return 2;
  return 1;
}

/**
 * A writing review's `review_log.grade`: a fail, a pass, or a pass with a slip (every stroke there, but one
 * written backwards or out of order; the learner's grading rule, 18 November 2026). Anything above 0 is a pass.
 */
export const WRITING_GRADE = { fail: 0, pass: 1, slip: 2 } as const;

export function writingLogGrade(passed: boolean, slip: boolean): number {
  if (!passed) return WRITING_GRADE.fail;
  return slip ? WRITING_GRADE.slip : WRITING_GRADE.pass;
}

/** Whether a logged writing review counts as Hard: a pass helped by a hint, or a pass with a slip. */
export function writingLoggedHard(grade: number, hintUsed: boolean): boolean {
  return grade > 0 && (hintUsed || grade === WRITING_GRADE.slip);
}

/** `hard`: the outline or replay helped, or the learner marked a slip. */
export function writingRating(passed: boolean, hard: boolean): Rating {
  if (!passed) return 'again';
  return hard ? 'hard' : 'good';
}

export interface ScheduledWriting {
  memory: CardMemory;
  box: LeitnerBox;
  /** Days until the next writing review. */
  interval: number;
  /** Local date YYYY-MM-DD. */
  dueDate: string;
}

/** One writing review of a kanji (`memory` null for a kanji never reviewed). */
export function scheduleWriting(
  memory: CardMemory | null,
  passed: boolean,
  hard: boolean,
  now: Date = new Date(),
  options: SchedulerOptions = {},
): ScheduledWriting {
  const review = scheduleReview(memory, writingRating(passed, hard), now, options);
  // A writing session doesn't repeat a kanji, so a fail comes back tomorrow rather than today.
  const interval = passed ? review.interval : 1;
  return { memory: review.memory, box: boxForStability(review.memory.stability), interval, dueDate: addLocalDays(now, interval) };
}

/**
 * The memory for a kanji put in `box` without a review (a manual change on the kanji page, a Compounds
 * drill miss): a stability typical of the box, keeping what FSRS knew about its difficulty.
 */
export function memoryForBox(
  box: LeitnerBox,
  now: Date = new Date(),
  previous: CardMemory | null = null,
  options: SchedulerOptions = {},
): ScheduledWriting {
  const stability = BOX_TYPICAL_STABILITY[box];
  const interval = intervalForStability(stability, options);
  return {
    memory: {
      stability,
      difficulty: previous?.difficulty ?? 5,
      state: 2, // Review
      reps: previous?.reps ?? 0,
      lapses: previous?.lapses ?? 0,
      lastReview: now.toISOString(),
    },
    box,
    interval,
    dueDate: addLocalDays(now, interval),
  };
}

/** When a kanji was due under the old fixed Leitner intervals (to carry those due dates over). */
export function leitnerDueDate(box: LeitnerBox, updatedAt: string): string {
  return addLocalDays(new Date(updatedAt), LEITNER_INTERVAL_DAYS[box]);
}

/**
 * SQL: the local date (YYYY-MM-DD) a progress row (alias `wp`) is due. Its FSRS due date, or for a row
 * not yet given an FSRS memory the old Leitner rule. Compare it with `date(?, 'localtime')`.
 */
export const WRITING_DUE_DATE_SQL = `COALESCE(wp.due_date, date(wp.updated_at, 'localtime', '+' || (CASE wp.box ${Object.entries(
  LEITNER_INTERVAL_DAYS,
)
  .map(([box, days]) => `WHEN ${box} THEN ${days}`)
  .join(' ')} END) || ' days'))`;
