import { localDateString } from '@/services/srs/dates';
import type { DailyGame, DailyLevel, DailyResult } from '@/types/daily';

import { addDays, dayNumber } from './rotation';

/**
 * Puzzles that wait (docs/daily-games.md 7). A result's `day` is the puzzle's day (the date it was made for), not the
 * day it was played: each game at each level steps through the days one puzzle at a time, and only moves on once the
 * learner is done with one. A day skipped costs nothing; the puzzle is there the next time.
 */

type Played = Pick<DailyResult, 'game' | 'day' | 'level' | 'solved' | 'finishedAt' | 'updatedAt'>;

/** When the learner was done with a result: when it finished, or (a Hive at 一人前 not yet ended) last played; else null. */
function doneAt(result: Played): string | null {
  return result.finishedAt ?? (result.solved ? result.updatedAt : null);
}

/** The local date a result was played on: when it finished, else when it was last played. */
export function playedOn(result: Pick<DailyResult, 'finishedAt' | 'updatedAt'>): string {
  return localDateString(new Date(result.finishedAt ?? result.updatedAt));
}

/**
 * The puzzle a game shows today at a level: the latest one played, while it is unfinished or was finished today; the
 * day after it once it was finished on an earlier day (never past today); today's when the level was never played.
 */
export function puzzleDay(results: readonly Played[], game: DailyGame, level: DailyLevel, today: string): string {
  let last: Played | null = null;
  for (const r of results) if (r.game === game && r.level === level && r.day <= today && (!last || r.day > last.day)) last = r;
  if (!last) return today;
  const done = doneAt(last);
  if (done === null || localDateString(new Date(done)) >= today) return last.day;
  return addDays(last.day, 1);
}

/** Puzzles waiting after `day`'s, up to today's (0 when `day` is today's). */
export const puzzlesWaiting = (day: string, today: string): number => Math.max(0, dayNumber(today) - dayNumber(day));

/** Whether the learner is done with this result (finished, or a Hive at 一人前), so the next puzzle may open. */
export const isDone = (result: Played | null | undefined): boolean => !!result && doneAt(result) !== null;
