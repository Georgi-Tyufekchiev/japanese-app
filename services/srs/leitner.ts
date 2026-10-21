import { LEITNER_INTERVAL_DAYS, type LeitnerBox, type LeitnerStatus } from '@/types/kanji';

/**
 * Leitner writing engine. A pass moves a kanji up one box (a New kanji starts in box 2, since it was
 * written correctly on first sight); a fail sends it to box 1. Box 5 is the ceiling.
 */
export function nextLeitnerBox(current: LeitnerStatus, passed: boolean): LeitnerBox {
  if (!passed) return 1;
  if (current === null) return 2;
  return Math.min(5, current + 1) as LeitnerBox;
}

/** Local calendar day number, so "due in 1 day" means tomorrow, whatever the time of the review. */
function localDay(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

/** Whether a kanji last moved into `box` at `updatedAt` is due for review on `now`'s local day. */
export function isLeitnerDue(box: LeitnerBox, updatedAt: string | Date, now: Date = new Date()): boolean {
  const since = typeof updatedAt === 'string' ? new Date(updatedAt) : updatedAt;
  if (Number.isNaN(since.getTime())) return true;
  return localDay(now) - localDay(since) >= LEITNER_INTERVAL_DAYS[box];
}

/**
 * SQL expression: the local date (YYYY-MM-DD) a progress row (alias `wp`) becomes due. Must match
 * isLeitnerDue; compare it with `date(?, 'localtime')`.
 */
export const LEITNER_DUE_DATE_SQL = `date(wp.updated_at, 'localtime', '+' || (CASE wp.box ${Object.entries(
  LEITNER_INTERVAL_DAYS,
)
  .map(([box, days]) => `WHEN ${box} THEN ${days}`)
  .join(' ')} END) || ' days')`;
