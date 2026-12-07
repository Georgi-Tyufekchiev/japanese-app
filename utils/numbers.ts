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

/** A count of まん or おく: as below 10,000, but a leading 1,000 is いっせん (1000万 いっせんまん). */
function unitCount(n: number): string {
  const reading = belowTenThousand(n);
  return Math.floor(n / 1000) === 1 ? `いっ${reading}` : reading;
}

/** How a number is read (0 - 999,999,999,999): 300 さんびゃく, 8000 はっせん, 12,000 いちまんにせん, 1億 いちおく. */
export function numberReading(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n >= 1_000_000_000_000) throw new Error(`Unsupported number ${n}`);
  if (n === 0) return 'ゼロ';
  const oku = Math.floor(n / 100_000_000);
  const man = Math.floor(n / 10_000) % 10_000;
  return `${oku ? `${unitCount(oku)}おく` : ''}${man ? `${unitCount(man)}まん` : ''}${belowTenThousand(n % 10_000)}`;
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
  /** 1-10 are words of their own (ひとつ, ふつか), learnt as words: none is marked as a sound change. */
  wordsToTen?: boolean;
  /** Counts only to 10 (つ): no 20 or 100. */
  upToTen?: boolean;
  /** What it counts, as words (ruby brackets): the learner's lesson notes' lists where they have them. */
  examples?: readonly CountedThing[];
  /** 20 and 100 when they don't follow from 10 and 6 (はたち); see `counterBeyondTen`. */
  twenty?: readonly string[];
  hundred?: readonly string[];
}

/** A thing a counter counts: the word (ruby brackets), its meaning, and its dictionary spelling when shown in kana. */
export interface CountedThing {
  ja: string;
  en: string;
  /** The dictionary's spelling (林檎) of a word shown in kana (りんご). */
  entry?: string;
}

const r = (...readings: string[]) => readings;
const thing = (ja: string, en: string, entry?: string): CountedThing => (entry ? { ja, en, entry } : { ja, en });

export const COUNTERS: readonly Counter[] = [
  {
    symbol: 'つ',
    reading: 'つ',
    counts: 'things in general (up to ten)',
    examples: [thing('りんご', 'apple', '林檎'), thing('みかん', 'mandarin', '蜜柑')],
    readings: [r('ひとつ'), r('ふたつ'), r('みっつ'), r('よっつ'), r('いつつ'), r('むっつ'), r('ななつ'), r('やっつ'), r('ここのつ'), r('とお')],
    howMany: 'いくつ',
    rule: 'The native Japanese numbers: learn them as words. 10 is とお, with no つ.',
    wordsToTen: true,
    upToTen: true,
  },
  {
    symbol: '人',
    reading: 'にん',
    counts: 'people',
    examples: [thing('学生[がくせい]', 'student'), thing('兄弟[きょうだい]', 'brothers and sisters')],
    readings: [r('ひとり'), r('ふたり'), r('さんにん'), r('よにん'), r('ごにん'), r('ろくにん'), r('しちにん', 'ななにん'), r('はちにん'), r('きゅうにん'), r('じゅうにん')],
    howMany: 'なんにん',
    rule: '1 and 2 are ひとり, ふたり; 4 is よにん (not よんにん).',
  },
  {
    symbol: '本',
    reading: 'ほん',
    counts: 'long, thin things',
    examples: [thing('鉛筆[えんぴつ]', 'pencil'), thing('バナナ', 'banana'), thing('傘[かさ]', 'umbrella'), thing('木[き]', 'tree')],
    readings: [r('いっぽん'), r('にほん'), r('さんぼん'), r('よんほん'), r('ごほん'), r('ろっぽん'), r('ななほん'), r('はっぽん', 'はちほん'), r('きゅうほん'), r('じゅっぽん', 'じっぽん')],
    howMany: 'なんぼん',
    rule: 'ぽん after 1, 6, 8, 10 (いっぽん); ぼん after 3 and 何[なん] (さんぼん); ほん otherwise.',
  },
  {
    symbol: '枚',
    reading: 'まい',
    counts: 'flat things',
    examples: [thing('切手[きって]', 'stamp'), thing('はがき', 'postcard', '葉書'), thing('紙[かみ]', 'paper'), thing('皿[さら]', 'plate')],
    readings: [r('いちまい'), r('にまい'), r('さんまい'), r('よんまい'), r('ごまい'), r('ろくまい'), r('ななまい'), r('はちまい'), r('きゅうまい'), r('じゅうまい')],
    howMany: 'なんまい',
    rule: 'No sound changes: number + まい.',
  },
  {
    symbol: '冊',
    reading: 'さつ',
    counts: 'books and magazines',
    examples: [thing('本[ほん]', 'book'), thing('ノート', 'notebook'), thing('雑誌[ざっし]', 'magazine')],
    readings: [r('いっさつ'), r('にさつ'), r('さんさつ'), r('よんさつ'), r('ごさつ'), r('ろくさつ'), r('ななさつ'), r('はっさつ'), r('きゅうさつ'), r('じゅっさつ', 'じっさつ')],
    howMany: 'なんさつ',
    rule: 'A small っ after 1, 8, 10 (いっさつ, はっさつ).',
  },
  {
    symbol: '匹',
    reading: 'ひき',
    counts: 'small animals',
    examples: [thing('猫[ねこ]', 'cat'), thing('犬[いぬ]', 'dog'), thing('魚[さかな]', 'fish'), thing('虫[むし]', 'insect')],
    readings: [r('いっぴき'), r('にひき'), r('さんびき'), r('よんひき'), r('ごひき'), r('ろっぴき'), r('ななひき'), r('はっぴき', 'はちひき'), r('きゅうひき'), r('じゅっぴき', 'じっぴき')],
    howMany: 'なんびき',
    rule: 'Like 本[ほん]: ぴき after 1, 6, 8, 10; びき after 3 and 何[なん]; ひき otherwise.',
  },
  {
    symbol: '個',
    reading: 'こ',
    counts: 'small, compact things',
    examples: [thing('卵[たまご]', 'egg'), thing('箱[はこ]', 'box')],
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
    counts: 'cups, glasses, bowls',
    examples: [thing('コーヒー', 'coffee'), thing('水[みず]', 'water'), thing('ご飯[はん]', 'a bowl of rice')],
    readings: [r('いっぱい'), r('にはい'), r('さんばい'), r('よんはい'), r('ごはい'), r('ろっぱい'), r('ななはい'), r('はっぱい', 'はちはい'), r('きゅうはい'), r('じゅっぱい', 'じっぱい')],
    howMany: 'なんばい',
    rule: 'Like 本[ほん]: ぱい after 1, 6, 8, 10; ばい after 3 and 何[なん]; はい otherwise.',
  },
  {
    symbol: '台',
    reading: 'だい',
    counts: 'machines and vehicles',
    examples: [thing('テレビ', 'TV'), thing('車[くるま]', 'car'), thing('自転車[じてんしゃ]', 'bicycle'), thing('パソコン', 'computer')],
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
    twenty: r('はたち', 'にじゅっさい'),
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

/** o'clock with am/pm and minutes, joined without spaces: ごご + よじ + はん (ごごよじはん). */
export function timeReading(half: 'am' | 'pm', h: number, m: number | 'half' | null): string {
  return `${half === 'am' ? 'ごぜん' : 'ごご'}${hourReading(h)}${m === 'half' ? 'はん' : m ? minuteReading(m) : ''}`;
}

/**
 * A year: the usual reading first, then the other if there is one. A last 4 is よ (にせんにじゅうよねん) and a last 7
 * gives しち then なな, as the 年 row of the How long table.
 */
export function yearReadings(y: number): string[] {
  const base = numberReading(y);
  const last = y % 10;
  if (last === 4) return [`${base.replace(/よん$/, 'よ')}ねん`];
  if (last === 7) return [`${base.replace(/なな$/, 'しち')}ねん`, `${base}ねん`];
  return [`${base}ねん`];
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

// ---------------------------------------------------------------------------
// Lengths of time
// ---------------------------------------------------------------------------

/**
 * How long, in the shape of a counter: hours, days, weeks, months and years. The readings are the table in Minna no
 * Nihongo lesson 11 (the learner's lesson notes), 7 with both しち and なな as there.
 */
export const DURATIONS: readonly Counter[] = [
  {
    symbol: '時間',
    reading: 'じかん',
    counts: 'hours, how long',
    readings: [r('いちじかん'), r('にじかん'), r('さんじかん'), r('よじかん'), r('ごじかん'), r('ろくじかん'), r('しちじかん', 'ななじかん'), r('はちじかん'), r('くじかん'), r('じゅうじかん')],
    howMany: 'なんじかん',
    rule: 'Read like o’clock: よじかん, しちじかん, くじかん. Ask how long with どのくらい.',
  },
  {
    symbol: '日',
    reading: 'にち',
    counts: 'days, how long',
    readings: [r('いちにち'), r('ふつか'), r('みっか'), r('よっか'), r('いつか'), r('むいか'), r('なのか'), r('ようか'), r('ここのか'), r('とおか')],
    howMany: 'なんにち',
    rule: 'One day is いちにち; 2 to 10 are the date words (ふつか … とおか).',
    wordsToTen: true,
    twenty: r('はつか'),
    hundred: r('ひゃくにち'),
  },
  {
    symbol: '週間',
    reading: 'しゅうかん',
    counts: 'weeks',
    readings: [r('いっしゅうかん'), r('にしゅうかん'), r('さんしゅうかん'), r('よんしゅうかん'), r('ごしゅうかん'), r('ろくしゅうかん'), r('しちしゅうかん', 'ななしゅうかん'), r('はっしゅうかん'), r('きゅうしゅうかん'), r('じゅっしゅうかん')],
    howMany: 'なんしゅうかん',
    rule: 'A small っ after 1, 8, 10 (いっしゅうかん, はっしゅうかん).',
  },
  {
    symbol: 'か月',
    reading: 'かげつ',
    counts: 'months',
    readings: [r('いっかげつ'), r('にかげつ'), r('さんかげつ'), r('よんかげつ'), r('ごかげつ'), r('ろっかげつ'), r('しちかげつ', 'ななかげつ'), r('はっかげつ'), r('きゅうかげつ'), r('じゅっかげつ')],
    howMany: 'なんかげつ',
    rule: 'A small っ after 1, 6, 8, 10 (いっかげつ, ろっかげつ).',
  },
  {
    symbol: '年',
    reading: 'ねん',
    counts: 'years',
    readings: [r('いちねん'), r('にねん'), r('さんねん'), r('よねん'), r('ごねん'), r('ろくねん'), r('しちねん', 'ななねん'), r('はちねん'), r('きゅうねん'), r('じゅうねん')],
    howMany: 'なんねん',
    rule: '4 years is よねん.',
  },
];

// ---------------------------------------------------------------------------
// The Counters & numbers tables (the phone's page and Onigi Reader's)
// ---------------------------------------------------------------------------

/** A number and how it is read. */
export interface NumberCell {
  label: string;
  reading: string;
  /** Another correct reading. */
  also?: string;
  /** Breaks the plain "number + counter" pattern: amber on the page. */
  special: boolean;
}

export interface NumberTable {
  /** Stable key: the phone picks its column counts by it. */
  key: string;
  title: string;
  /** One line; ruby brackets allowed (utils/ruby.ts). */
  note: string;
  cells: NumberCell[];
  /** Past the main run, shown with the question word: a counter's 20 and 100. */
  extra?: NumberCell[];
  /** The question word: 何本, 何時, いくつ. */
  howMany?: NumberCell;
}

export interface NumberTopic {
  key: string;
  label: string;
  tables: NumberTable[];
}

/**
 * 20 and 100 of a counter: 20 ends as 10 does (にじゅっぽん, にじっぽん), and 100 takes 6's ending (ろっぽん →
 * ひゃっぽん, ろくにん → ひゃくにん); a counter's own `twenty` / `hundred` overrides that (はたち, はつか).
 */
export function counterBeyondTen(counter: Counter): { n: number; readings: readonly string[] }[] {
  if (counter.upToTen) return [];
  const twenty = counter.twenty ?? counter.readings[9].map((reading) => `に${reading}`);
  const hundred = counter.hundred ?? [counter.readings[5][0].replace(/^ろ([くっ])/, 'ひゃ$1')];
  return [
    { n: 20, readings: twenty },
    { n: 100, readings: hundred },
  ];
}

/** A counter's (or a length of time's) 1-10, then 20 and 100, then its question word. */
export function counterTable(counter: Counter): NumberTable {
  const kana = counter.symbol === 'つ';
  const cell = (n: number, readings: readonly string[]): NumberCell => ({
    label: `${n}${counter.symbol}`,
    reading: readings[0],
    also: readings[1],
    special: !(counter.wordsToTen && n <= 10) && readings[0] !== `${numberReading(n)}${counter.reading}`,
  });
  return {
    key: counter.symbol,
    title: `${counter.symbol} · ${counter.counts}`,
    note: counter.rule,
    cells: counter.readings.map((readings, i) => cell(i + 1, readings)),
    extra: counterBeyondTen(counter).map(({ n, readings }) => cell(n, readings)),
    howMany: { label: kana ? 'いくつ' : `何${counter.symbol}`, reading: counter.howMany, special: false },
  };
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const plainHundred = (n: number) => `${n === 100 ? '' : numberReading(n / 100)}ひゃく`;
const plainThousand = (n: number) => `${n === 1000 ? '' : numberReading(n / 1000)}せん`;
/** The second reading of 0, 4, 7 and 9. */
const OTHER_DIGIT_READING: Record<number, string> = { 0: 'れい', 4: 'し', 7: 'しち', 9: 'く' };

/** Numbers, Prices, Time and Dates: the tables after the counters. */
export const NUMBER_TOPICS: readonly NumberTopic[] = [
  {
    key: 'numbers',
    label: 'Numbers',
    tables: [
      {
        key: 'basic',
        title: '0 to 10',
        note: '0, 4, 7 and 9 have two readings, and counters, times and dates pick one: よじ, しちがつ, くがつ.',
        cells: range(0, 10).map((n) => ({ label: `${n}`, reading: numberReading(n), also: OTHER_DIGIT_READING[n], special: false })),
      },
      {
        key: 'hundreds',
        title: 'Hundreds & thousands',
        note: 'Sound changes at 300, 600, 800, 3,000 and 8,000.',
        cells: [
          ...range(1, 9).map((k) => k * 100).map((n) => ({ label: formatNumber(n), reading: numberReading(n), special: numberReading(n) !== plainHundred(n) })),
          ...range(1, 9).map((k) => k * 1000).map((n) => ({ label: formatNumber(n), reading: numberReading(n), special: numberReading(n) !== plainThousand(n) })),
        ],
      },
      {
        key: 'man',
        title: '10,000 and up',
        note: 'Japanese counts in units of 10,000 (まん) and 100,000,000 (おく): a million is 100万. 1万 keeps its いち, unlike ひゃく and せん.',
        cells: [
          { n: 10_000, label: '1万' },
          { n: 100_000, label: '10万' },
          { n: 1_000_000, label: '100万' },
          { n: 10_000_000, label: '1000万' },
          { n: 100_000_000, label: '1億' },
        ].map(({ n, label }) => ({ label, reading: numberReading(n), special: n === 10_000 || n === 10_000_000 })),
      },
    ],
  },
  {
    key: 'prices',
    label: 'Prices',
    tables: [
      {
        key: 'yen',
        title: 'Yen',
        note: 'The number + えん, but a 4 at the end is よ: 4円 よえん, 14円 じゅうよえん.',
        cells: [1, 4, 5, 10, 14, 50, 100, 400, 500, 1000, 5000, 10_000].map((n) => ({
          label: `${formatNumber(n)}円`,
          reading: yenReading(n),
          special: yenReading(n) !== `${numberReading(n)}えん`,
        })),
        howMany: { label: 'いくら', reading: 'いくら', special: false },
      },
    ],
  },
  {
    key: 'time',
    label: 'Time',
    tables: [
      {
        key: 'hours',
        title: "O'clock",
        note: '4時 よじ, 7時 しちじ, 9時 くじ. Half past is 半[はん] (はん): |3時[さんじ]半[はん].',
        cells: range(1, 12).map((h) => ({ label: `${h}時`, reading: hourReading(h), special: hourReading(h) !== `${numberReading(h)}じ` })),
        howMany: { label: '何時', reading: 'なんじ', special: false },
      },
      {
        key: 'minutes',
        title: 'Minutes',
        note: 'ぷん after 1, 3, 4, 6, 8 and 10 (いっぷん, さんぷん); ふん after 2, 5, 7, 9.',
        cells: [...range(1, 10), 15, 20, 30, 45].map((m) => ({
          label: `${m}分`,
          reading: minuteReading(m),
          // The lesson notes give 7分 both ways.
          also: m === 7 ? 'しちふん' : undefined,
          special: minuteReading(m).endsWith('ぷん'),
        })),
        howMany: { label: '何分', reading: 'なんぷん', special: false },
      },
    ],
  },
  {
    key: 'dates',
    label: 'Dates',
    tables: [
      {
        key: 'months',
        title: 'Months',
        note: 'The number + がつ, but 4月 しがつ, 7月 しちがつ, 9月 くがつ.',
        cells: MONTHS.map((reading, i) => ({ label: `${i + 1}月`, reading, special: reading !== `${numberReading(i + 1)}がつ` })),
        howMany: { label: '何月', reading: 'なんがつ', special: false },
      },
      {
        key: 'days',
        title: 'Days of the month',
        note: 'Days 1-10, 14, 20 and 24 are words of their own; the others are number + にち.',
        // 1-10 are learnt as words; amber marks the later ones that are words too (14, 20, 24).
        cells: range(1, 31).map((d) => ({ label: `${d}日`, reading: dayReading(d), special: d > 10 && !dayReading(d).endsWith('にち') })),
        howMany: { label: '何日', reading: 'なんにち', special: false },
      },
      {
        key: 'weekdays',
        title: 'Days of the week',
        note: 'Each day is named after an element: 月[げつ] moon, 火[か] fire, 水[すい] water, 木[もく] tree, 金[きん] gold, 土[ど] earth, 日[にち] sun.',
        cells: WEEKDAYS.map((day) => ({ label: day.symbol, reading: day.reading, special: false })),
        howMany: { label: '何曜日', reading: 'なんようび', special: false },
      },
    ],
  },
];
