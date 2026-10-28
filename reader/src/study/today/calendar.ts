import { getDatabase } from '@/services/db/connection';
import { addLocalDays, localDateString } from '@/services/srs/dates';

/** One day of the review calendar; `count` is null after today. */
export interface CalendarDay {
  date: string;
  count: number | null;
}

/**
 * The last `weeks` weeks as columns of seven days, Monday first, ending with the week holding today (later days
 * have no count). Days are local calendar days, as the streak counts them.
 */
export function calendarWeeks(counts: ReadonlyMap<string, number>, today: Date, weeks: number): CalendarDay[][] {
  const mondayOffset = (today.getDay() + 6) % 7;
  const todayKey = localDateString(today);
  const columns: CalendarDay[][] = [];
  for (let week = weeks - 1; week >= 0; week--) {
    const column: CalendarDay[] = [];
    for (let weekday = 0; weekday < 7; weekday++) {
      const date = addLocalDays(today, weekday - mondayOffset - week * 7);
      column.push({ date, count: date > todayKey ? null : (counts.get(date) ?? 0) });
    }
    columns.push(column);
  }
  return columns;
}

/** A day's shade, 0 (none) to 4, against the busiest day shown, so a light week still reads. */
export function calendarLevel(count: number, busiest: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0 || busiest <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((count / busiest) * 4))) as 1 | 2 | 3 | 4;
}

/** Reviews per local day since `from` (practice included, like the streak). */
export async function getReviewCounts(from: Date): Promise<Map<string, number>> {
  const rows = await getDatabase().getAllAsync<{ day: string; n: number }>(
    `SELECT date(reviewed_at, 'localtime') AS day, COUNT(*) AS n FROM review_log WHERE reviewed_at >= ? GROUP BY day`,
    [from.toISOString()],
  );
  return new Map(rows.map((row) => [row.day, row.n]));
}
