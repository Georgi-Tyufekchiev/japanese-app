import { addLocalDays } from '@/services/srs/dates';

/**
 * Stats history on this PC (docs/pc-reader.md 4.10). Known words are derived from the cards, so their past isn't
 * stored anywhere: one small snapshot per local day is kept here (`chrome.storage.local`, key `stats`), never in
 * user.db, so backups, merge and sync are untouched. Pure: state in, state out.
 */

export interface DaySnapshot {
  /** Words known that day (marked, or held for weeks as a card). */
  known: number;
  /** Words met: with a flashcard, in My words or in a list, or marked known. */
  words: number;
}

export interface StatsState {
  version: 1;
  /** Local date YYYY-MM-DD -> the day's last snapshot. */
  days: Record<string, DaySnapshot>;
}

export const emptyStats = (): StatsState => ({ version: 1, days: {} });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const count = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** A stored value as a state; throws on damage (the store falls back to an empty history). */
export function validateStats(value: unknown): StatsState {
  const raw = value as { version?: unknown; days?: unknown } | null;
  if (!raw || raw.version !== 1 || typeof raw.days !== 'object' || raw.days === null) throw new Error('Not a stats history');
  const days: Record<string, DaySnapshot> = {};
  for (const [day, snap] of Object.entries(raw.days)) {
    const s = snap as Partial<DaySnapshot> | null;
    if (!DAY.test(day) || !s || !count(s.known) || !count(s.words)) continue; // drop a damaged day, keep the rest
    days[day] = { known: s.known, words: s.words };
  }
  return { version: 1, days };
}

/** Records `snapshot` as `day`'s (the last write of a day wins). Returns the same object when nothing changed. */
export function withSnapshot(state: StatsState, day: string, snapshot: DaySnapshot): StatsState {
  const old = state.days[day];
  if (old && old.known === snapshot.known && old.words === snapshot.words) return state;
  return { ...state, days: { ...state.days, [day]: snapshot } };
}

export interface SeriesPoint {
  day: string;
  known: number;
  /** False for a day carried forward from the last snapshot. */
  measured: boolean;
}

/**
 * Known words for each of the `length` days ending `today`. A day without a snapshot repeats the last earlier one
 * (the count can't have been seen to change); days before the first snapshot are left out.
 */
export function knownSeries(state: StatsState, today: Date, length: number): SeriesPoint[] {
  const measured = Object.keys(state.days).sort();
  const points: SeriesPoint[] = [];
  let last: number | undefined;
  let next = 0;
  const first = addLocalDays(today, -(length - 1));
  // The latest snapshot before the window seeds the carry-forward.
  while (next < measured.length && measured[next] < first) last = state.days[measured[next++]].known;
  for (let i = length - 1; i >= 0; i--) {
    const day = addLocalDays(today, -i);
    const own = state.days[day];
    if (own) last = own.known;
    if (last !== undefined) points.push({ day, known: last, measured: !!own });
  }
  return points;
}

/** Words learned in the window: the rise from its first to its last point (never negative). */
export function knownGain(points: readonly SeriesPoint[]): number {
  if (points.length < 2) return 0;
  return Math.max(0, points[points.length - 1].known - points[0].known);
}

export interface WeekBucket {
  /** The Monday that starts the week, local YYYY-MM-DD. */
  start: string;
  count: number;
}

/** Per-day counts as `weeks` weekly totals ending with the week that holds `today` (Monday first). */
export function weeklyTotals(perDay: ReadonlyMap<string, number>, today: Date, weeks: number): WeekBucket[] {
  const monday = addLocalDays(today, -((today.getDay() + 6) % 7));
  const buckets: WeekBucket[] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const start = addLocalDays(new Date(`${monday}T12:00:00`), -w * 7);
    let total = 0;
    for (let d = 0; d < 7; d++) total += perDay.get(addLocalDays(new Date(`${start}T12:00:00`), d)) ?? 0;
    buckets.push({ start, count: total });
  }
  return buckets;
}
