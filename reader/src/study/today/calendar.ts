import { getStudyDayCounts } from '@/services/db/today';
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

/**
 * How many weeks the calendar shows (F11): from the week of the first review, so it is not mostly empty boxes, but at
 * least `min` weeks (a fresh start still looks like a calendar) and at most `max`.
 */
export function calendarWeekCount(counts: ReadonlyMap<string, number>, today: Date, min = 12, max = 26): number {
  const days = [...counts].filter(([, n]) => n > 0).map(([day]) => day);
  if (days.length === 0) return min;
  const first = days.reduce((a, b) => (a < b ? a : b));
  const mondayOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
  const [y, m, d] = first.split('-').map(Number);
  const weeks = Math.round((mondayOf(today).getTime() - mondayOf(new Date(y, m - 1, d)).getTime()) / (7 * 86400000)) + 1;
  return Math.max(min, Math.min(max, weeks));
}

/**
 * The month named above a week's column: at the first week of each month. The first column goes unnamed when the next
 * one starts another month, as the two names would run into each other.
 */
export function calendarMonths(weeks: readonly CalendarDay[][]): string[] {
  const month = (week: CalendarDay[]) => week[0].date.slice(0, 7);
  return weeks.map((week, index) => {
    const starts = index === 0 ? weeks.length < 2 || month(weeks[1]) === month(week) : month(week) !== month(weeks[index - 1]);
    return starts ? new Date(`${week[0].date}T12:00:00`).toLocaleDateString('en-GB', { month: 'short' }) : '';
  });
}

/** A day's shade, 0 (none) to 4, against the busiest day shown, so a light week still reads. */
export function calendarLevel(count: number, busiest: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0 || busiest <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((count / busiest) * 4))) as 1 | 2 | 3 | 4;
}

/** Reviews and practice answers per local day since `from`, as the streak counts them (`getStudyDayCounts`). */
export const getReviewCounts = getStudyDayCounts;
