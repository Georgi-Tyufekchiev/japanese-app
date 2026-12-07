import { createRandom, type Random } from '@/utils/daily/seed';
import {
  COUNTERS,
  counterTable,
  dayReading,
  DURATIONS,
  formatNumber,
  hourReading,
  minuteReading,
  MONTHS,
  numberReading,
  WEEKDAYS,
  yearReadings,
  yenReading,
  type Counter,
} from '@/utils/numbers';

/**
 * Number listening (docs/number-listening.md): rounds of numbers, prices, times, dates and counted things, spoken as
 * kana readings from utils/numbers.ts. Pure and seeded: the same seed and options give the same round. Never
 * `Math.random`; the seed comes from the screen.
 */

export type NumberListeningKind = 'numbers' | 'prices' | 'time' | 'dates' | 'counters' | 'durations';
export type NumberSize = 'small' | 'medium' | 'large';

/** The chips of the picker, Mix last. */
export const NUMBER_LISTENING_KINDS: readonly { key: NumberListeningKind | 'mix'; label: string }[] = [
  { key: 'numbers', label: 'Numbers' },
  { key: 'prices', label: 'Prices' },
  { key: 'time', label: 'Time' },
  { key: 'dates', label: 'Dates' },
  { key: 'counters', label: 'Counters' },
  { key: 'durations', label: 'How long' },
  { key: 'mix', label: 'Mix' },
];

export const NUMBER_SIZES: readonly { key: NumberSize; label: string }[] = [
  { key: 'small', label: 'to 999' },
  { key: 'medium', label: 'to 99,999' },
  { key: 'large', label: '10万 and up' },
];

/** Speed factor for the Slower replay (both apps). */
export const NUMBER_SLOWER = 0.5;

/**
 * What the voice says as separate utterances, a short pause apart. Japanese voices ignore spaces, so 'ごご よじ
 * にじゅっぷん' sent whole runs together and the hour swallows the minutes. The parts of `spoken`, and a long number
 * also after its おく and まん ('さんじゅうにまん よんせん'), except before a lone えん.
 */
export function spokenChunks(spoken: string): string[] {
  return spoken
    .split(' ')
    .filter((part) => part !== '')
    .flatMap((part) => part.split(/(?<=おく|まん)(?=.)/).reduce<string[]>((out, piece) => {
      if (piece === 'えん' && out.length > 0) out[out.length - 1] += piece;
      else out.push(piece);
      return out;
    }, []));
}

export type NumberExpected =
  | { type: 'number'; value: number }
  | { type: 'time'; half: 'am' | 'pm'; hour: number; minute: number | 'half' | null }
  /** weekday: 0 = Monday ... 6 = Sunday (the order of WEEKDAYS) */
  | { type: 'date'; year: number; month: number; day: number; weekday: number }
  | { type: 'counted'; value: number; symbol: string };

export interface NumberItem {
  id: string;
  kind: NumberListeningKind;
  /** Kana only; parts split by one space ('ごご よじ はん'). */
  spoken: string;
  written: string;
  tricky: boolean;
  expected: NumberExpected;
  /** The counter or unit symbols to pick from (counters and How long). */
  choices?: string[];
}

export interface DigitField {
  type: 'digits';
  key: string;
  maxDigits: number;
  suffix?: string;
  /** May be left blank (counts as 0). */
  optional?: boolean;
}

export interface ChoiceGroup {
  type: 'choice';
  key: string;
  options: { key: string; label: string }[];
}

export type AnswerField = DigitField | ChoiceGroup;
export type NumberAnswer = Record<string, string>;

export interface NumberCheck {
  correct: boolean;
  /** One entry per field or group key. */
  parts: Record<string, boolean>;
}

// ---------------------------------------------------------------------------
// Answer
// ---------------------------------------------------------------------------

const WEEKDAY_OPTIONS = WEEKDAYS.map((day, i) => ({ key: `${i}`, label: day.symbol[0] }));

/**
 * What the screen asks for, in the order to draw it: time is 午前/午後, hour, minutes (optional); dates are year,
 * month, day, then the weekday; counters and How long are the number, then the symbol; numbers and prices one number.
 */
export function answerFields(item: NumberItem): AnswerField[] {
  const { expected } = item;
  switch (expected.type) {
    case 'number':
      return [{ type: 'digits', key: 'value', maxDigits: 9, ...(item.kind === 'prices' ? { suffix: '円' } : {}) }];
    case 'time':
      return [
        { type: 'choice', key: 'half', options: [{ key: 'am', label: '午前' }, { key: 'pm', label: '午後' }] },
        { type: 'digits', key: 'hour', maxDigits: 2, suffix: '時' },
        { type: 'digits', key: 'minute', maxDigits: 2, suffix: '分', optional: true },
      ];
    case 'date':
      return [
        { type: 'digits', key: 'year', maxDigits: 4, suffix: '年' },
        { type: 'digits', key: 'month', maxDigits: 2, suffix: '月' },
        { type: 'digits', key: 'day', maxDigits: 2, suffix: '日' },
        { type: 'choice', key: 'weekday', options: WEEKDAY_OPTIONS },
      ];
    case 'counted':
      return [
        { type: 'digits', key: 'value', maxDigits: 3 },
        { type: 'choice', key: 'symbol', options: (item.choices ?? []).map((symbol) => ({ key: symbol, label: symbol })) },
      ];
  }
}

/** The right answer of each field, as text to compare. */
function expectedParts(expected: NumberExpected): Record<string, string> {
  switch (expected.type) {
    case 'number':
      return { value: `${expected.value}` };
    case 'time':
      return {
        half: expected.half,
        hour: `${expected.hour}`,
        minute: `${expected.minute === 'half' ? 30 : (expected.minute ?? 0)}`,
      };
    case 'date':
      return {
        year: `${expected.year}`,
        month: `${expected.month}`,
        day: `${expected.day}`,
        weekday: `${expected.weekday}`,
      };
    case 'counted':
      return { value: `${expected.value}`, symbol: expected.symbol };
  }
}

/** Digits compared as numbers (commas, spaces and leading zeros ignored); a blank optional field is 0. */
export function checkNumberAnswer(item: NumberItem, answer: NumberAnswer): NumberCheck {
  const right = expectedParts(item.expected);
  const parts: Record<string, boolean> = {};
  for (const field of answerFields(item)) {
    const given = answer[field.key] ?? '';
    if (field.type === 'choice') {
      parts[field.key] = given === right[field.key];
      continue;
    }
    const digits = given.replace(/[,\s]/g, '');
    if (digits === '') parts[field.key] = !!field.optional && Number(right[field.key]) === 0;
    else parts[field.key] = /^\d+$/.test(digits) && Number(digits) === Number(right[field.key]);
  }
  return { correct: Object.values(parts).every(Boolean), parts };
}

// ---------------------------------------------------------------------------
// Drawing items
// ---------------------------------------------------------------------------

const DIGIT_NAMES = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];

/** Each digit + its unit, no sound changes (a 1 before ひゃく, せん, じゅう is still dropped). */
function plainBelowTenThousand(n: number): string {
  const unit = (digit: number, name: string) => (digit === 0 ? '' : `${digit === 1 && name !== '' ? '' : DIGIT_NAMES[digit]}${name}`);
  return (
    unit(Math.floor(n / 1000), 'せん') +
    unit(Math.floor(n / 100) % 10, 'ひゃく') +
    unit(Math.floor(n / 10) % 10, 'じゅう') +
    unit(n % 10, '')
  );
}

function plainReading(n: number): string {
  const oku = Math.floor(n / 100_000_000);
  const man = Math.floor(n / 10_000) % 10_000;
  return `${oku ? `${plainBelowTenThousand(oku)}おく` : ''}${man ? `${plainBelowTenThousand(man)}まん` : ''}${plainBelowTenThousand(n % 10_000)}`;
}

const isTrickyNumber = (n: number) => numberReading(n) !== plainReading(n);

const SIZE_DIGITS: Record<NumberSize, [number, number]> = { small: [1, 3], medium: [4, 5], large: [6, 9] };

function drawNumber(rng: Random, size: NumberSize): number {
  const [low, high] = SIZE_DIGITS[size];
  const count = low + rng.int(high - low + 1);
  let value = 1 + rng.int(9);
  for (let i = 1; i < count; i += 1) value = value * 10 + (rng.next() < 0.4 ? 0 : 1 + rng.int(9));
  if (size === 'large' && rng.next() < 0.5) value = Math.floor(value / 10_000) * 10_000;
  return value;
}

function numbersItem(rng: Random, size: NumberSize): Draft {
  const value = drawNumber(rng, size);
  return {
    kind: 'numbers',
    spoken: numberReading(value),
    written: formatNumber(value),
    tricky: isTrickyNumber(value),
    expected: { type: 'number', value },
  };
}

function drawPrice(rng: Random): number {
  const band = rng.int(3);
  let price: number;
  if (band === 0) {
    price = 1 + rng.int(999);
    if (rng.next() < 0.5) price = Math.max(10, Math.floor(price / 10) * 10);
  } else if (band === 1) {
    const ending = rng.pick([0, 0, 50, 80, 98, -1]);
    price = (1 + rng.int(99)) * 100 + (ending === -1 ? rng.int(100) : ending);
  } else {
    price = (10 + rng.int(990)) * 1000 + (rng.next() < 0.3 ? (1 + rng.int(9)) * 100 : 0);
  }
  if (rng.next() < 0.15 && price % 10 === 0) price += 4;
  return price;
}

function pricesItem(rng: Random): Draft {
  const value = drawPrice(rng);
  return {
    kind: 'prices',
    spoken: yenReading(value),
    written: `${formatNumber(value)}円`,
    tricky: isTrickyNumber(value) || value % 10 === 4,
    expected: { type: 'number', value },
  };
}

function timeItem(rng: Random): Draft {
  const half = rng.next() < 0.5 ? 'am' : 'pm';
  // 午前12時 is rare (midnight is 午前0時): 12 only after 午後, as noon.
  const hour = 1 + rng.int(half === 'am' ? 11 : 12);
  const roll = rng.next();
  let minute: number | 'half' | null;
  if (roll < 0.25) minute = null;
  else if (roll < 0.45) minute = 'half';
  else minute = rng.next() < 0.5 ? 5 * (1 + rng.int(11)) : 1 + rng.int(59);
  let minuteSpoken = minute === 'half' ? 'はん' : minute ? minuteReading(minute) : '';
  // The page's table gives 7分 both ways.
  if (minute === 7 && rng.next() < 0.5) minuteSpoken = 'しちふん';
  const parts = [half === 'am' ? 'ごぜん' : 'ごご', hourReading(hour), minuteSpoken].filter(Boolean);
  const written = `${half === 'am' ? '午前' : '午後'}${hour}時${minute === 'half' ? '半' : minute ? `${minute}分` : ''}`;
  return {
    kind: 'time',
    spoken: parts.join(' '),
    written,
    tricky: [4, 7, 9].includes(hour) || minuteSpoken.endsWith('ぷん'),
    expected: { type: 'time', half, hour, minute },
  };
}

function weekdayOf(y: number, m: number, d: number): number {
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

function dateItem(rng: Random): Draft {
  const year = 1990 + rng.int(46);
  const month = 1 + rng.int(12);
  const day = 1 + rng.int(new Date(Date.UTC(year, month, 0)).getUTCDate());
  const weekday = weekdayOf(year, month, day);
  const years = yearReadings(year);
  const yearSpoken = years.length > 1 && rng.next() < 0.3 ? years[1] : years[0];
  return {
    kind: 'dates',
    spoken: [yearSpoken, MONTHS[month - 1], dayReading(day), WEEKDAYS[weekday].reading].join(' '),
    written: `${year}年${month}月${day}日（${WEEKDAYS[weekday].symbol[0]}）`,
    tricky:
      (day <= 10 || day === 14 || day === 20 || day === 24) || [4, 7, 9].includes(month) || [4, 7, 9].includes(year % 10),
    expected: { type: 'date', year, month, day, weekday },
  };
}

/** A counter's readings at n (1-10, 20, 100), all of them; empty when it has none there. */
function readingsAt(counter: Counter, n: number): readonly string[] {
  const table = counterTable(counter);
  const cell = n <= 10 ? table.cells[n - 1] : table.extra?.find((c) => c.label === `${n}${counter.symbol}`);
  return cell ? [cell.reading, ...(cell.also ? [cell.also] : [])] : [];
}

/** The counters of `pool` that can stand beside `counter` at n: they have that n and never read `spoken`. */
export function distractorCounters(counter: Counter, n: number, spoken: string, pool: readonly Counter[] = COUNTERS): Counter[] {
  return pool.filter((other) => {
    if (other.symbol === counter.symbol) return false;
    const readings = readingsAt(other, n);
    return readings.length > 0 && !readings.includes(spoken);
  });
}

function countedItem(rng: Random, kind: 'counters' | 'durations'): Draft {
  const pool = kind === 'counters' ? COUNTERS : DURATIONS;
  const counter = rng.pick(pool);
  let n: number;
  const roll = rng.next();
  if (!counter.upToTen && roll < 0.15) n = 20;
  else if (!counter.upToTen && roll < 0.3) n = 100;
  else n = 1 + rng.int(10);
  const table = counterTable(counter);
  const cell = (n <= 10 ? table.cells[n - 1] : table.extra?.find((c) => c.label === `${n}${counter.symbol}`))!;
  const spoken = cell.also && rng.next() < 0.3 ? cell.also : cell.reading;
  const choices =
    kind === 'durations'
      ? DURATIONS.map((d) => d.symbol)
      : rng
          .shuffle([counter, ...rng.shuffle(distractorCounters(counter, n, spoken, pool)).slice(0, 3)])
          .map((c) => c.symbol);
  return {
    kind,
    spoken,
    written: cell.label,
    tricky: cell.special || counter.symbol === 'つ',
    expected: { type: 'counted', value: n, symbol: counter.symbol },
    choices,
  };
}

type Draft = Omit<NumberItem, 'id'>;

function drawItem(rng: Random, kind: NumberListeningKind, size: NumberSize): Draft {
  switch (kind) {
    case 'numbers':
      return numbersItem(rng, size);
    case 'prices':
      return pricesItem(rng);
    case 'time':
      return timeItem(rng);
    case 'dates':
      return dateItem(rng);
    case 'counters':
    case 'durations':
      return countedItem(rng, kind);
  }
}

const MAX_DRAWS = 50;
const ALL_KINDS: readonly NumberListeningKind[] = ['numbers', 'prices', 'time', 'dates', 'counters', 'durations'];

/**
 * A round: half the items tricky, half plain (shuffled); each is redrawn until it matches its target and is not
 * already in the round (at most 50 draws, then the last one without a repeat, or the last, is kept). Mix picks a
 * kind per item, with Numbers at 'medium'.
 */
export function buildNumberRound(input: {
  kind: NumberListeningKind | 'mix';
  size: NumberSize;
  seed: number;
  count?: number;
}): NumberItem[] {
  const { kind, size, seed, count = 10 } = input;
  const rng = createRandom(seed);
  const targets = rng.shuffle(Array.from({ length: count }, (_, i) => i % 2 === 0));
  const used = new Set<string>();
  const round: NumberItem[] = [];
  targets.forEach((target, index) => {
    const itemKind = kind === 'mix' ? rng.pick(ALL_KINDS) : kind;
    const itemSize = kind === 'mix' ? 'medium' : size;
    let chosen: Draft | undefined;
    let fresh: Draft | undefined;
    for (let draw = 0; draw < MAX_DRAWS; draw += 1) {
      const draft = drawItem(rng, itemKind, itemSize);
      chosen = draft;
      if (used.has(draft.written)) continue;
      fresh = draft;
      if (draft.tricky === target) break;
    }
    const final = fresh ?? chosen!;
    used.add(final.written);
    round.push({ id: `${seed}:${index}`, ...final });
  });
  return round;
}
