import type { RetentionKind } from '@/services/db/fsrsParameters';
import { calibrationVerdict, type Calibration } from '@/services/srs/calibration';
import { addLocalDays, localDateString } from '@/services/srs/dates';
import { GROUP_MIN, weakest, type OutcomeGroup } from '@/services/srs/outcomes';
import type { PracticeLogKind } from '@/types/practice';
import { PRACTICE_FORMAT_LABELS } from '@/types/review';
import type { ForecastDay } from '@/types/review';

import {
  forecastMinutes,
  KIND_NAMES,
  KINDS,
  minutesPhrase,
  percentOf,
  STICKING_ORDER,
  type KeepingUpAnswer,
  type StickingKind,
} from './statsAnswers';
import { canonicalPatternId } from './grammarPatterns';

/**
 * What the phone's Stats page shows, as plain data (docs/stats.md): the study calendar, the next days' bars, the
 * "is it sticking" rows and the "where it slips" view. Pure: `services/db/stats.ts` and `today.ts` load the figures,
 * these only shape them, so every empty state is decided here and pinned by a test.
 */

/** Weeks the calendar shows. */
export const CALENDAR_WEEKS = 16;
/** Days the forecast bars show (tomorrow on). */
export const FORECAST_DAYS = 14;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** A date string (YYYY-MM-DD) as a local noon, so no daylight-saving edge moves the day. */
function parseDay(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

/** "Thu" for a YYYY-MM-DD date. */
export const weekdayName = (date: string): string => WEEKDAYS[parseDay(date).getDay()];

/** "T": the weekday's first letter, for the labels under the bars. */
export const weekdayInitial = (date: string): string => weekdayName(date).charAt(0);

/** "Thu 12" for a YYYY-MM-DD date. */
export const dayName = (date: string): string => `${weekdayName(date)} ${parseDay(date).getDate()}`;

export interface CalendarCell {
  date: string;
  /** Reviews and practice answers that day. */
  count: number;
  /** 0 = none; 1-4 = quartiles of the learner's own non-zero days, so a light day still shows. */
  level: 0 | 1 | 2 | 3 | 4;
  /** After today: drawn as an empty slot, never as a missed day. */
  future: boolean;
}

export interface CalendarGrid {
  /** Weeks, oldest first; each has seven cells, Monday to Sunday. */
  columns: CalendarCell[][];
  /** Month names over the columns that hold the 1st of a month (and the first column, when there is room). */
  months: { column: number; label: string }[];
  /** Days with something studied in the grid. */
  studiedDays: number;
}

/**
 * The level of each non-zero count among the learner's own: its rank among the non-zero days (ties at their middle),
 * cut in quarters. A learner who always does the same amount gets the middle level, never the lightest.
 */
function levelsOf(counts: number[]): (count: number) => 1 | 2 | 3 | 4 {
  const sorted = counts.filter((n) => n > 0).sort((a, b) => a - b);
  return (count) => {
    if (sorted.length === 0) return 1;
    const below = sorted.filter((n) => n < count).length;
    const equal = sorted.filter((n) => n === count).length;
    const position = (below + equal / 2) / sorted.length;
    return (Math.min(3, Math.floor(position * 4)) + 1) as 1 | 2 | 3 | 4;
  };
}

/**
 * The study calendar: `weeks` columns ending with the week of `now` (Monday to Sunday, days after today marked
 * `future`). `counts` maps local dates to what was studied that day (`getStudyDayCounts`).
 */
export function calendarGrid(counts: Map<string, number>, now: Date, weeks = CALENDAR_WEEKS): CalendarGrid {
  const today = localDateString(now);
  const sinceMonday = (now.getDay() + 6) % 7;
  const first = -(sinceMonday + (weeks - 1) * 7);
  const dates = Array.from({ length: weeks * 7 }, (_, i) => addLocalDays(now, first + i));
  const level = levelsOf(dates.filter((d) => d <= today).map((d) => counts.get(d) ?? 0));
  const columns = Array.from({ length: weeks }, (_, week) =>
    dates.slice(week * 7, week * 7 + 7).map((date): CalendarCell => {
      const future = date > today;
      const count = future ? 0 : (counts.get(date) ?? 0);
      return { date, count, level: count > 0 ? level(count) : 0, future };
    }),
  );

  const months: CalendarGrid['months'] = [];
  columns.forEach((column, index) => {
    const firstOfMonth = column.find((cell) => cell.date.endsWith('-01'));
    if (firstOfMonth) months.push({ column: index, label: MONTHS[Number(firstOfMonth.date.slice(5, 7)) - 1] });
  });
  // The first column names its month when the next label is far enough away not to touch it.
  if (months.length === 0 || months[0].column >= 3) {
    months.unshift({ column: 0, label: MONTHS[Number(columns[0][0].date.slice(5, 7)) - 1] });
  }
  // A label in the last column would run off the edge.
  const shown = months.filter((m) => m.column < weeks - 1);
  const studiedDays = columns.reduce((sum, column) => sum + column.filter((cell) => cell.count > 0).length, 0);
  return { columns, months: shown, studiedDays };
}

/** "Studied 11 of the last 14 days" (+ the streak when it is more than a day); null before any review. */
export function keepingUpLine(keeping: KeepingUpAnswer): string {
  if (keeping.verdict === 'none') return 'No reviews yet';
  const days = `Studied ${keeping.days} of the last ${keeping.of} days`;
  return keeping.streak > 1 ? `${days} · ${keeping.streak} day streak` : days;
}

export interface ForecastBar {
  date: string;
  cards: number;
  writing: number;
  /** Minutes the day's reviews take at the learner's median times; null while no review has been timed. */
  minutes: number | null;
}

/**
 * The next days' bars: flashcards and writing already scheduled (both lists cover the same days, tomorrow on), with
 * the minutes they take at each kind's median time (`forecastMinutes`).
 */
export function forecastBars(
  cards: readonly ForecastDay[],
  writing: readonly ForecastDay[],
  time: Record<'writing' | 'kanji' | 'word', { medianSeconds: number | null }>,
): ForecastBar[] {
  const days = cards.map((day, i) => ({ date: day.date, cards: day.count, writing: writing[i]?.count ?? 0 }));
  const minutes = forecastMinutes(days, time);
  return days.map((day, i) => ({ ...day, minutes: minutes ? minutes[i].minutes : null }));
}

const reviewsPhrase = (n: number) => `${n} ${n === 1 ? 'review' : 'reviews'}`;

/** "8–31 reviews a day · about 6 min": the headline over the bars (`KeepingUpAnswer.ahead`); null when nothing is scheduled. */
export function aheadLine(ahead: KeepingUpAnswer['ahead']): string | null {
  if (!ahead) return null;
  const range = ahead.min === ahead.max ? `${reviewsPhrase(ahead.min)} a day` : `${ahead.min}–${ahead.max} reviews a day`;
  return ahead.minutesPerDay === null ? range : `${range} · ${minutesPhrase(ahead.minutesPerDay)}`;
}

/** "Thu 12 · 18 reviews · about 4 min": the line under the bars for the day tapped. */
export function forecastDayLine(bar: ForecastBar): string {
  const parts = [dayName(bar.date), reviewsPhrase(bar.cards + bar.writing)];
  if (bar.minutes !== null && bar.cards + bar.writing > 0) parts.push(minutesPhrase(bar.minutes));
  return parts.join(' · ');
}

/** Whether a sticking row reads as the plan being met, remembered less, or more. */
export const VERDICT_WORDS = { close: 'As planned', optimistic: 'Below plan', cautious: 'Above plan' } as const;

export type StickingRow =
  | {
      kind: StickingKind;
      name: string;
      remembered: number;
      expected: number;
      counted: number;
      verdict: keyof typeof VERDICT_WORDS;
    }
  | { kind: StickingKind; name: string; counted: number; verdict: null };

/**
 * Per kind, in the order the PC answers in: what was remembered against what the schedule expected, once the kind has
 * `minimum` reviews (the same minimum and verdict as `stickingAnswer`); a kind with fewer is a row with no verdict.
 */
export function stickingRows(calibration: Record<RetentionKind, Calibration>, minimum: number): StickingRow[] {
  return STICKING_ORDER.map((kind): StickingRow => {
    const c = calibration[kind];
    const verdict = calibrationVerdict(c, minimum);
    if (verdict && c.actual !== null && c.predicted !== null) {
      return { kind, name: KIND_NAMES[kind], remembered: c.actual, expected: c.predicted, counted: c.counted, verdict };
    }
    return { kind, name: KIND_NAMES[kind], counted: c.counted, verdict: null };
  });
}

/** "87% · expected 90%". */
export const stickingValue = (row: { remembered: number; expected: number }): string =>
  `${percentOf(row.remembered)} · expected ${percentOf(row.expected)}`;

/** The line for kinds without enough reviews yet; null when every kind has. */
export function stickingPending(rows: readonly StickingRow[], minimum: number): string | null {
  const waiting = rows.filter((r) => r.verdict === null);
  if (waiting.length === 0) return null;
  const from = `shown from ${minimum} reviews`;
  return waiting.length === rows.length ? `Shown from ${minimum} reviews` : `${waiting.map((r) => r.name).join(', ')} · ${from}`;
}

export interface SlipRow {
  label: string;
  count: number;
  /** Share remembered, 0-1. */
  rate: number;
  /** Remembered at least 8 points less often than reviews overall. */
  slips: boolean;
}

export interface SlipSection {
  title: string;
  rows: SlipRow[];
}

export interface SlipsView {
  kind: RetentionKind;
  name: string;
  overall: number;
  counted: number;
  sections: SlipSection[];
}

/** The groupings the phone shows; the card-style one and the outline's effect stay on the PC. */
const SLIP_GROUPINGS = ['By JLPT level', 'By stroke count', 'By part of speech'];

/** What `getLearningProfile` returns, as far as this view reads it. */
interface ProfileInput {
  counted: number;
  overall: number | null;
  maturity: OutcomeGroup[];
  groups: { title: string; groups: OutcomeGroup[]; weakest: OutcomeGroup[] }[];
}

/**
 * Where a kind slips: the share remembered by memory age and by the item groupings, naming the groups remembered 8
 * points below the rest (`weakest`). Null until the kind has `minimum` reviews (100, as the PC); a group is drawn from
 * `GROUP_MIN` reviews, memory age included (a band of three reviews says nothing). Memory age never names a weakest:
 * young memories slip more by nature.
 */
export function slipsView(kind: RetentionKind, profile: ProfileInput, minimum: number): SlipsView | null {
  if (profile.counted < minimum || profile.overall === null) return null;
  const sections: SlipSection[] = [];
  const maturity = profile.maturity.filter((g) => g.count >= GROUP_MIN);
  if (maturity.length > 1) {
    sections.push({ title: 'By memory age', rows: maturity.map((g) => ({ ...g, slips: false })) });
  }
  for (const title of SLIP_GROUPINGS) {
    const group = profile.groups.find((g) => g.title === title);
    if (!group) continue;
    const weak = new Set(group.weakest.map((w) => w.label));
    const rows = group.groups.filter((g) => g.count >= GROUP_MIN).map((g) => ({ ...g, slips: weak.has(g.label) }));
    if (rows.length > 1) sections.push({ title, rows });
  }
  return { kind, name: KIND_NAMES[kind], overall: profile.overall, counted: profile.counted, sections };
}

/** Days of practice answers "In practice" looks at. */
export const PRACTICE_DAYS = 90;
/** The answers a kind of question needs before it has a bar. */
export const PRACTICE_MIN = 20;
/** "Grammar missed most": the answers and misses a pattern needs, and how many are named. */
const MISSED_ANSWERS = 4;
const MISSED_MISSES = 2;
const MISSED_SHOWN = 5;

/** The kinds of question, in the order shown, by the names Practice gives them. */
const PRACTICE_KINDS: readonly [PracticeLogKind, string][] = [
  ['reading', PRACTICE_FORMAT_LABELS.reading],
  ['listening', PRACTICE_FORMAT_LABELS.listening],
  ['cloze', PRACTICE_FORMAT_LABELS.cloze],
  ['compounds', PRACTICE_FORMAT_LABELS.compounds],
  ['grammar', 'Grammar'],
  ['song', 'Songs'],
];

/** The answers of one kind of question (and, for grammar, one pattern). */
export interface PracticeCount {
  format: PracticeLogKind;
  patternId: string | null;
  total: number;
  right: number;
}

export interface MissedPattern {
  id: string;
  right: number;
  total: number;
}

export interface PracticeView {
  rows: SlipRow[];
  missed: MissedPattern[];
}

/**
 * Practice, the grammar drill and the songs: the share right per kind of question, a kind slipping when it is 8 points
 * under the rest of the answers (the rule of `slipsView`), and the grammar patterns missed most.
 */
export function practiceView(counts: readonly PracticeCount[]): PracticeView {
  const all = counts.reduce((sum, c) => ({ total: sum.total + c.total, right: sum.right + c.right }), { total: 0, right: 0 });
  const rows = PRACTICE_KINDS.flatMap(([format, label]): SlipRow[] => {
    let total = 0;
    let right = 0;
    for (const c of counts) {
      if (c.format !== format) continue;
      total += c.total;
      right += c.right;
    }
    if (total < PRACTICE_MIN) return [];
    const group = { label, count: total, rate: right / total };
    const rest = all.total - total;
    return [{ ...group, slips: rest > 0 && weakest([group], (all.right - right) / rest).length > 0 }];
  });

  const patterns = new Map<string, MissedPattern>();
  for (const c of counts) {
    if (c.patternId === null) continue;
    const id = canonicalPatternId(c.patternId);
    const pattern = patterns.get(id) ?? { id, right: 0, total: 0 };
    patterns.set(id, { id, right: pattern.right + c.right, total: pattern.total + c.total });
  }
  const missed = [...patterns.values()]
    .filter((p) => p.total >= MISSED_ANSWERS && p.total - p.right >= MISSED_MISSES)
    .sort((a, b) => a.right * b.total - b.right * a.total || b.total - a.total || (a.id < b.id ? -1 : 1))
    .slice(0, MISSED_SHOWN);
  return { rows, missed };
}

/** The kinds the "where it slips" control offers: those with enough reviews, in the PC's order. */
export const slipKinds = (counted: Record<RetentionKind, number>, minimum: number): RetentionKind[] =>
  KINDS.filter((kind) => counted[kind] >= minimum);
