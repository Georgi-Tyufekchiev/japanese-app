/**
 * Japanese numbers, counters, dates, times and prices, with their sound changes (いっぽん, さんびゃく) and
 * irregular readings (ひとり, ついたち, はつか). Hand-made tables: the dictionary has the counters but not
 * how they read after each number. Used by the Counters & numbers page and its quiz.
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
    rule: 'ぽん after 1, 6, 8, 10 (いっぽん); ぼん after 3 and 何 (さんぼん); ほん otherwise.',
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
    rule: 'Like 本: ぴき after 1, 6, 8, 10; びき after 3 and 何; ひき otherwise.',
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
    rule: 'Like 回, but 3rd floor and "which floor" take が: さんがい, なんがい.',
  },
  {
    symbol: '杯',
    reading: 'はい',
    counts: 'cups and glasses of a drink, bowls of rice',
    readings: [r('いっぱい'), r('にはい'), r('さんばい'), r('よんはい'), r('ごはい'), r('ろっぱい'), r('ななはい'), r('はっぱい', 'はちはい'), r('きゅうはい'), r('じゅっぱい', 'じっぱい')],
    howMany: 'なんばい',
    rule: 'Like 本: ぱい after 1, 6, 8, 10; ばい after 3 and 何; はい otherwise.',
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
  const tens = Math.floor(m / 10);
  const units = m % 10;
  const tensPart = tens === 0 ? '' : `${tens === 1 ? '' : DIGITS[tens]}じゅう`;
  if (units === 0) return `${tensPart.replace(/じゅう$/, 'じゅっ')}ぷん`;
  return `${tensPart}${MINUTE_UNITS[units]}`;
}

/** Other accepted readings of a number of minutes (はちふん, じっぷん). */
function minuteAlternatives(m: number): string[] {
  const usual = minuteReading(m);
  const others: string[] = [];
  if (m % 10 === 8) others.push(usual.replace(/はっぷん$/, 'はちふん'));
  if (m % 10 === 0) others.push(usual.replace(/じゅっぷん$/, 'じっぷん'));
  return others;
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

// ---------------------------------------------------------------------------
// Quiz
// ---------------------------------------------------------------------------

export type NumberKind = 'counters' | 'time' | 'dates' | 'prices';

export const NUMBER_KINDS: readonly { kind: NumberKind; label: string }[] = [
  { kind: 'counters', label: 'Counters' },
  { kind: 'time', label: 'Time' },
  { kind: 'dates', label: 'Dates' },
  { kind: 'prices', label: 'Prices' },
];

export interface NumberQuestion {
  kind: NumberKind;
  /** What is shown: 3本, 4時15分, 4月8日, 1,500円. */
  prompt: string;
  /** What it means, under the prompt. */
  hint: string;
  /** The usual reading. */
  answer: string;
  /** Every correct reading (the answer first). */
  accepted: string[];
  /** Four readings, one of them the answer. */
  choices: string[];
  /** The rule behind the answer, shown after answering. */
  explain: string;
}

/** Typical mistakes, tried in both directions to make believable wrong answers. */
const CONFUSIONS: readonly [string, string][] = [
  ['いっ', 'いち'], ['ろっ', 'ろく'], ['はっ', 'はち'], ['じゅっ', 'じゅう'],
  ['ぽん', 'ほん'], ['ぼん', 'ほん'], ['ぴき', 'ひき'], ['びき', 'ひき'], ['ぱい', 'はい'], ['ばい', 'はい'],
  ['ぷん', 'ふん'], ['がい', 'かい'], ['びゃく', 'ひゃく'], ['ぴゃく', 'ひゃく'], ['ぜん', 'せん'],
  ['ひとり', 'いちにん'], ['ふたり', 'ににん'], ['よにん', 'よんにん'],
  ['よじ', 'よんじ'], ['くじ', 'きゅうじ'], ['しちじ', 'ななじ'],
  ['しがつ', 'よんがつ'], ['くがつ', 'きゅうがつ'], ['しちがつ', 'なながつ'],
  ['ついたち', 'いちにち'], ['ふつか', 'ににち'], ['みっか', 'さんにち'], ['よっか', 'よんにち'],
  ['いつか', 'ごにち'], ['むいか', 'ろくにち'], ['なのか', 'ななにち'], ['ようか', 'はちにち'],
  ['ここのか', 'きゅうにち'], ['とおか', 'じゅうにち'], ['はつか', 'にじゅうにち'], ['くにち', 'きゅうにち'],
  ['よえん', 'よんえん'], ['みっつ', 'さんつ'], ['よっつ', 'よんつ'], ['ここのつ', 'きゅうつ'],
];

/** Wrong readings made from the answer by one or two typical mistakes. */
export function mistakesFor(answer: string): string[] {
  const once = new Set<string>();
  for (const [a, b] of CONFUSIONS) {
    if (answer.includes(a)) once.add(answer.replace(a, b));
    if (answer.includes(b)) once.add(answer.replace(b, a));
  }
  const twice = new Set<string>();
  for (const reading of once) {
    for (const [a, b] of CONFUSIONS) {
      if (reading.includes(a)) twice.add(reading.replace(a, b));
      if (reading.includes(b)) twice.add(reading.replace(b, a));
    }
  }
  return [...once, ...twice].filter((reading) => reading !== answer);
}

type Random = () => number;

function pick<T>(items: readonly T[], random: Random): T {
  return items[Math.floor(random() * items.length)];
}

function shuffle<T>(items: readonly T[], random: Random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** The answer and three wrong choices: typical mistakes first, then readings of neighbouring values. */
function withChoices(
  question: Omit<NumberQuestion, 'choices'>,
  neighbours: string[],
  random: Random,
): NumberQuestion {
  const wrong = [...shuffle(mistakesFor(question.answer), random), ...shuffle(neighbours, random)].filter(
    (reading, i, all) => !question.accepted.includes(reading) && all.indexOf(reading) === i,
  );
  return { ...question, choices: shuffle([question.answer, ...wrong.slice(0, 3)], random) };
}

function counterQuestion(random: Random): NumberQuestion {
  const counter = pick(COUNTERS, random);
  const n = 1 + Math.floor(random() * 10);
  const accepted = [...counter.readings[n - 1]];
  return withChoices(
    {
      kind: 'counters',
      prompt: counter.symbol === 'つ' ? `${n}つ` : `${n}${counter.symbol}`,
      hint: `${n} · ${counter.counts}`,
      answer: accepted[0],
      accepted,
      explain: counter.rule,
    },
    counter.readings.flat().filter((reading) => !accepted.includes(reading)),
    random,
  );
}

function timeQuestion(random: Random): NumberQuestion {
  const h = 1 + Math.floor(random() * 12);
  const m = pick([0, 0, 30, 5, 10, 15, 20, 40, 45, 1, 3, 4, 6, 8], random);
  const minutes = m === 0 ? '' : m === 30 ? 'はん' : minuteReading(m);
  const answer = `${hourReading(h)}${minutes}`;
  const accepted = [answer, ...minuteAlternatives(m).map((alt) => `${hourReading(h)}${alt}`)];
  if (m === 30) accepted.push(`${hourReading(h)}${minuteReading(30)}`);
  return withChoices(
    {
      kind: 'time',
      prompt: `${h}時${m === 0 ? '' : m === 30 ? '半' : `${m}分`}`,
      hint: `${h}:${String(m).padStart(2, '0')}`,
      answer,
      accepted,
      explain: '4時 よじ, 7時 しちじ, 9時 くじ. Minutes are ぷん after 1, 3, 4, 6, 8 and 10 (いっぷん, さんぷん), ふん otherwise; 半 (はん) is half past.',
    },
    [hourReading(h === 12 ? 11 : h + 1), hourReading(h === 1 ? 2 : h - 1)].map((hour) => `${hour}${minutes}`),
    random,
  );
}

function dateQuestion(random: Random): NumberQuestion {
  const month = 1 + Math.floor(random() * 12);
  // Mostly the days with their own readings, which are the ones to practise.
  const day = random() < 0.7 ? pick([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 20, 24], random) : 1 + Math.floor(random() * 31);
  const answer = `${MONTHS[month - 1]}${dayReading(day)}`;
  return withChoices(
    {
      kind: 'dates',
      prompt: `${month}月${day}日`,
      hint: new Date(2026, month - 1, day).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }),
      answer,
      accepted: [answer],
      explain: 'Days 1-10, 14, 20 and 24 have their own words (ついたち, ふつか, … はつか); the rest are number + にち. 4月 しがつ, 7月 しちがつ, 9月 くがつ.',
    },
    [dayReading(day === 31 ? 30 : day + 1), dayReading(day === 1 ? 2 : day - 1)].map((d) => `${MONTHS[month - 1]}${d}`),
    random,
  );
}

function priceQuestion(random: Random): NumberQuestion {
  const n = pick(
    [
      () => (1 + Math.floor(random() * 9)) * 100, // 300, 600, 800
      () => (1 + Math.floor(random() * 9)) * 1000 + pick([0, 0, 300, 500, 600, 800], random),
      () => (1 + Math.floor(random() * 9)) * 10 + pick([0, 4], random),
      () => (1 + Math.floor(random() * 9)) * 10_000 + pick([0, 3000, 8000], random),
    ],
    random,
  )();
  const answer = yenReading(n);
  return withChoices(
    {
      kind: 'prices',
      prompt: `${formatNumber(n)}円`,
      hint: `¥${formatNumber(n)}`,
      answer,
      accepted: [answer],
      explain: '300 さんびゃく, 600 ろっぴゃく, 800 はっぴゃく, 3,000 さんぜん, 8,000 はっせん, 10,000 いちまん; a 4 at the end is よえん.',
    },
    [yenReading(n + (n >= 1000 ? 1000 : 100)), yenReading(n >= 200 ? n - 100 : n + 10)],
    random,
  );
}

const MAKERS: Record<NumberKind, (random: Random) => NumberQuestion> = {
  counters: counterQuestion,
  time: timeQuestion,
  dates: dateQuestion,
  prices: priceQuestion,
};

/** A round of questions from the chosen kinds, without repeating a prompt. */
export function numberQuiz(kinds: readonly NumberKind[], count: number, random: Random = Math.random): NumberQuestion[] {
  const chosen = kinds.length > 0 ? kinds : NUMBER_KINDS.map((k) => k.kind);
  const questions: NumberQuestion[] = [];
  const prompts = new Set<string>();
  for (let tries = 0; questions.length < count && tries < count * 20; tries += 1) {
    const question = MAKERS[chosen[tries % chosen.length]](random);
    if (prompts.has(question.prompt) || question.choices.length < 4) continue;
    prompts.add(question.prompt);
    questions.push(question);
  }
  return shuffle(questions, random);
}
