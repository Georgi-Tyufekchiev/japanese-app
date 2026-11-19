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

/**
 * The ISO instants of local midnight on `day` (YYYY-MM-DD) and on the next day: a `review_log.reviewed_at` or card
 * timestamp (`toISOString()`, so it compares as text) falls on that local day when `start <= x AND x < end`. A range
 * can use an index where `date(x, 'localtime') = ?` reads the whole table; built with `new Date(y, m - 1, d)`, a day
 * with a daylight saving change is 23 or 25 hours long.
 */
export function localDayBounds(day: string): { start: string; end: string } {
  const [y, m, d] = day.split('-').map(Number);
  return {
    start: new Date(y, m - 1, d).toISOString(),
    end: new Date(y, m - 1, d + 1).toISOString(),
  };
}

/**
 * SQL: the timestamp column `column` falls on the local day `day` (YYYY-MM-DD), as a range an index on it can use
 * (`date(x, 'localtime') = ?` reads the whole table). The bounds come from `localDayBounds`, so they are digits and
 * punctuation only and go into the text, which keeps the parameter lists of the queries as they were.
 */
export function inLocalDay(column: string, day: string): string {
  const { start, end } = localDayBounds(day);
  return `(${column} >= '${start}' AND ${column} < '${end}')`;
}
