/** Local dates are YYYY-MM-DD strings; date math goes through local noon to stay clear of DST edges. */
function parse(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

function format(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(date: string, days: number): string {
  const d = parse(date);
  d.setDate(d.getDate() + days);
  return format(d);
}

/** Monday of the week containing `date`. */
export function weekStart(date: string): string {
  const weekday = (parse(date).getDay() + 6) % 7; // Monday 0 ... Sunday 6
  return addDays(date, -weekday);
}

/** Shade of a calendar cell: 0 = no reviews, then 1-9, 10-24, 25-49, 50+. */
export function studyLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count < 10) return 1;
  if (count < 25) return 2;
  if (count < 50) return 3;
  return 4;
}

export interface CalendarCell {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  /** After today: drawn empty. */
  future: boolean;
}

/**
 * The last `weeks` weeks as columns (oldest first) of seven days, Monday to Sunday; the last column is
 * the current week. `counts` maps local dates to reviews that day.
 */
export function buildStudyCalendar(counts: Record<string, number>, today: string, weeks: number): CalendarCell[][] {
  const first = addDays(weekStart(today), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = addDays(first, w * 7 + d);
      const count = counts[date] ?? 0;
      return { date, count, level: studyLevel(count), future: date > today };
    }),
  );
}

/** Reviews per week for the last `weeks` weeks, oldest first; the last entry is the current week. */
export function weeklyTotals(
  counts: Record<string, number>,
  today: string,
  weeks: number,
): { weekStart: string; total: number }[] {
  return buildStudyCalendar(counts, today, weeks).map((column) => ({
    weekStart: column[0].date,
    total: column.reduce((sum, cell) => sum + cell.count, 0),
  }));
}

/** Days with at least one review among the last `days` days (today included). */
export function activeDays(counts: Record<string, number>, today: string, days: number): number {
  let active = 0;
  for (let i = 0; i < days; i += 1) if ((counts[addDays(today, -i)] ?? 0) > 0) active += 1;
  return active;
}
