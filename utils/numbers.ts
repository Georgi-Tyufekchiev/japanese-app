/**
 * Japanese numbers, counters, dates, times and prices, with their sound changes (いっぽん, さんびゃく) and
 * irregular readings (ひとり, ついたち, はつか). Hand-made tables: the dictionary has the counters but not
 * how they read after each number. Used by the Counters & numbers page.
 */

const DIGITS = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];

function belowTenThousand(n: number): string {
  const thousands = Math.floor(n / 1000);
  const hundreds = Math.floor(n / 100) % 10;
  const tens = Math.floor(n / 10) % 10;
  const units = n % 10;
  let reading = '';
  if (thousands) {
    reading += { 1: 'せん', 3: 'さんぜん', 8: 'はっせん' }[thousands] ?? `${DIGITS[thousands]}せん`;
  }
  if (hundreds) {
    reading += { 1: 'ひゃく', 3: 'さんびゃく', 6: 'ろっぴゃく', 8: 'はっぴゃく' }[hundreds] ?? `${DIGITS[hundreds]}ひゃく`;
  }
  if (tens) reading += `${tens === 1 ? '' : DIGITS[tens]}じゅう`;
  if (units) reading += DIGITS[units];
  return reading;
}

/** How a number is read (0 - 99,999,999): 300 さんびゃく, 8000 はっせん, 12,000 いちまんにせん. */
export function numberReading(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n >= 100_000_000) throw new Error(`Unsupported number ${n}`);
  if (n === 0) return 'ゼロ';
  const man = Math.floor(n / 10_000);
  return `${man ? `${belowTenThousand(man)}まん` : ''}${belowTenThousand(n % 10_000)}`;
}

/** 1,500 */
export function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

// ---------------------------------------------------------------------------
// Counters
// ---------------------------------------------------------------------------

export interface Counter {
  symbol: string;
  /** The counter on its own. */
  reading: string;
  counts: string;
  /** Readings for 1-10: the first is the usual one, others are also correct. */
  readings: readonly (readonly string[])[];
  /** "How many?" */
  howMany: string;
  /** The sound changes in one line. */
  rule: string;
}

const r = (...readings: string[]) => readings;

export const COUNTERS: readonly Counter[] = [
  {
    symbol: 'つ',
    reading: 'つ',
    counts: 'things in general (up to ten)',
    readings: [r('ひとつ'), r('ふたつ'), r('みっつ'), r('よっつ'), r('いつつ'), r('むっつ'), r('ななつ'), r('やっつ'), r('ここのつ'), r('とお')],
    howMany: 'いくつ',
    rule: 'The native Japanese numbers: learn them as words. 10 is とお, with no つ.',
  },
  {
    symbol: '人',
    reading: 'にん',
    counts: 'people',
    readings: [r('ひとり'), r('ふたり'), r('さんにん'), r('よにん'), r('ごにん'), r('ろくにん'), r('しちにん', 'ななにん'), r('はちにん'), r('きゅうにん'), r('じゅうにん')],
    howMany: 'なんにん',
    rule: '1 and 2 are ひとり, ふたり; 4 is よにん (not よんにん).',
  },
  {
    symbol: '本',
    reading: 'ほん',
    counts: 'long, thin things: pens, bottles, trees, umbrellas',
    readings: [r('いっぽん'), r('にほん'), r('さんぼん'), r('よんほん'), r('ごほん'), r('ろっぽん'), r('ななほん'), r('はっぽん', 'はちほん'), r('きゅうほん'), r('じゅっぽん', 'じっぽん')],
    howMany: 'なんぼん',
    rule: 'ぽん after 1, 6, 8, 10 (いっぽん); ぼん after 3 and 何[なん] (さんぼん); ほん otherwise.',
  },
  {
    symbol: '枚',
    reading: 'まい',
    counts: 'flat things: paper, tickets, shirts, plates',
    readings: [r('いちまい'), r('にまい'), r('さんまい'), r('よんまい'), r('ごまい'), r('ろくまい'), r('ななまい'), r('はちまい'), r('きゅうまい'), r('じゅうまい')],
    howMany: 'なんまい',
    rule: 'No sound changes: number + まい.',
  },
  {
    symbol: '冊',
    reading: 'さつ',
    counts: 'books, notebooks, magazines',
    readings: [r('いっさつ'), r('にさつ'), r('さんさつ'), r('よんさつ'), r('ごさつ'), r('ろくさつ'), r('ななさつ'), r('はっさつ'), r('きゅうさつ'), r('じゅっさつ', 'じっさつ')],
    howMany: 'なんさつ',
    rule: 'A small っ after 1, 8, 10 (いっさつ, はっさつ).',
  },
  {
    symbol: '匹',
    reading: 'ひき',
    counts: 'small animals: cats, dogs, fish, insects',
    readings: [r('いっぴき'), r('にひき'), r('さんびき'), r('よんひき'), r('ごひき'), r('ろっぴき'), r('ななひき'), r('はっぴき', 'はちひき'), r('きゅうひき'), r('じゅっぴき', 'じっぴき')],
    howMany: 'なんびき',
    rule: 'Like 本[ほん]: ぴき after 1, 6, 8, 10; びき after 3 and 何[なん]; ひき otherwise.',
  },
  {
    symbol: '個',
    reading: 'こ',
    counts: 'small, round or compact things: apples, eggs, pieces',
    readings: [r('いっこ'), r('にこ'), r('さんこ'), r('よんこ'), r('ごこ'), r('ろっこ'), r('ななこ'), r('はっこ', 'はちこ'), r('きゅうこ'), r('じゅっこ', 'じっこ')],
    howMany: 'なんこ',
    rule: 'A small っ after 1, 6, 8, 10 (いっこ, ろっこ).',
  },
  {
    symbol: '回',
    reading: 'かい',
    counts: 'times, occurrences',
    readings: [r('いっかい'), r('にかい'), r('さんかい'), r('よんかい'), r('ごかい'), r('ろっかい'), r('ななかい'), r('はっかい', 'はちかい'), r('きゅうかい'), r('じゅっかい', 'じっかい')],
    howMany: 'なんかい',
    rule: 'A small っ after 1, 6, 8, 10 (いっかい, ろっかい).',
  },
  {
    symbol: '階',
    reading: 'かい',
    counts: 'floors of a building',
    readings: [r('いっかい'), r('にかい'), r('さんがい', 'さんかい'), r('よんかい'), r('ごかい'), r('ろっかい'), r('ななかい'), r('はっかい', 'はちかい'), r('きゅうかい'), r('じゅっかい', 'じっかい')],
    howMany: 'なんがい',
    rule: 'Like 回[かい], but 3rd floor and "which floor" take が: さんがい, なんがい.',
  },
  {
    symbol: '杯',
    reading: 'はい',
    counts: 'cups and glasses of a drink, bowls of rice',
    readings: [r('いっぱい'), r('にはい'), r('さんばい'), r('よんはい'), r('ごはい'), r('ろっぱい'), r('ななはい'), r('はっぱい', 'はちはい'), r('きゅうはい'), r('じゅっぱい', 'じっぱい')],
    howMany: 'なんばい',
    rule: 'Like 本[ほん]: ぱい after 1, 6, 8, 10; ばい after 3 and 何[なん]; はい otherwise.',
  },
  {
    symbol: '台',
    reading: 'だい',
    counts: 'machines and vehicles: cars, bikes, computers',
    readings: [r('いちだい'), r('にだい'), r('さんだい'), r('よんだい'), r('ごだい'), r('ろくだい'), r('ななだい'), r('はちだい'), r('きゅうだい'), r('じゅうだい')],
    howMany: 'なんだい',
    rule: 'No sound changes: number + だい.',
  },
  {
    symbol: '歳',
    reading: 'さい',
    counts: 'years of age',
    readings: [r('いっさい'), r('にさい'), r('さんさい'), r('よんさい'), r('ごさい'), r('ろくさい'), r('ななさい'), r('はっさい'), r('きゅうさい'), r('じゅっさい', 'じっさい')],
    howMany: 'なんさい',
    rule: 'A small っ after 1, 8, 10; 20 years old is はたち. Politely, how old: おいくつ.',
  },
];

// ---------------------------------------------------------------------------
// Time and dates
// ---------------------------------------------------------------------------

/** o'clock, 1-12 */
export function hourReading(h: number): string {
  return { 4: 'よじ', 7: 'しちじ', 9: 'くじ' }[h] ?? `${numberReading(h)}じ`;
}

const MINUTE_UNITS = ['', 'いっぷん', 'にふん', 'さんぷん', 'よんぷん', 'ごふん', 'ろっぷん', 'ななふん', 'はっぷん', 'きゅうふん'];

/** Minutes, 1-59: ぷん after 1, 3, 4, 6, 8 and the tens. */
export function minuteReading(m: number): string {
  if (!Number.isInteger(m) || m < 1 || m > 59) throw new Error(`Unsupported minute ${m}`);
  const tens = Math.floor(m / 10);
  const units = m % 10;
  const tensPart = tens === 0 ? '' : `${tens === 1 ? '' : DIGITS[tens]}じゅう`;
  if (units === 0) return `${tensPart.replace(/じゅう$/, 'じゅっ')}ぷん`;
  return `${tensPart}${MINUTE_UNITS[units]}`;
}

export const MONTHS = [
  'いちがつ', 'にがつ', 'さんがつ', 'しがつ', 'ごがつ', 'ろくがつ',
  'しちがつ', 'はちがつ', 'くがつ', 'じゅうがつ', 'じゅういちがつ', 'じゅうにがつ',
];

const SPECIAL_DAYS: Record<number, string> = {
  1: 'ついたち', 2: 'ふつか', 3: 'みっか', 4: 'よっか', 5: 'いつか', 6: 'むいか', 7: 'なのか',
  8: 'ようか', 9: 'ここのか', 10: 'とおか', 14: 'じゅうよっか', 20: 'はつか', 24: 'にじゅうよっか',
};

/** Day of the month, 1-31: 1-10, 14, 20 and 24 are their own words; the rest are number + にち. */
export function dayReading(d: number): string {
  if (!Number.isInteger(d) || d < 1 || d > 31) throw new Error(`Unsupported day ${d}`);
  if (SPECIAL_DAYS[d]) return SPECIAL_DAYS[d];
  const tens = Math.floor(d / 10);
  const units = d % 10;
  const unit = { 7: 'しち', 9: 'く' }[units] ?? DIGITS[units];
  return `${tens === 0 ? '' : `${tens === 1 ? '' : DIGITS[tens]}じゅう`}${unit}にち`;
}

export const WEEKDAYS = [
  { symbol: '月曜日', reading: 'げつようび', meaning: 'Monday (moon)' },
  { symbol: '火曜日', reading: 'かようび', meaning: 'Tuesday (fire)' },
  { symbol: '水曜日', reading: 'すいようび', meaning: 'Wednesday (water)' },
  { symbol: '木曜日', reading: 'もくようび', meaning: 'Thursday (tree)' },
  { symbol: '金曜日', reading: 'きんようび', meaning: 'Friday (gold)' },
  { symbol: '土曜日', reading: 'どようび', meaning: 'Saturday (earth)' },
  { symbol: '日曜日', reading: 'にちようび', meaning: 'Sunday (sun)' },
] as const;

/** A price in yen: 4 at the end is よ (よえん). */
export function yenReading(n: number): string {
  const number = numberReading(n);
  return `${n % 10 === 4 ? number.replace(/よん$/, 'よ') : number}えん`;
}
