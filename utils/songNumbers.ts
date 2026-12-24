import type { Word } from '@/types/kanji';

import { COUNTERS, DURATIONS, hourReading, minuteReading, MONTHS, numberReading, type Counter } from './numbers';
import type { Piece, WordMatch } from './sentence';

/**
 * Numbers in a song line (docs/songs.md 11.10): 一日 as the first of the month or one day, 十分 as ten minutes or enough,
 * 後, 前 and 目 after a count, and how a number and its counter are read together (ひゃっかい). Ids come from the piece's
 * candidates only (`services/db/songWords.ts` adds the dictionary's entries of a number's spelling). Pure.
 */

type WordPiece = Extract<Piece, { kind: 'word' }>;

/** What a rule of `songContext.ts` or here says of a piece. */
export interface Decision {
  /** The dictionary word the line says it is. */
  id?: number;
  /** The meaning of it: its number, or words of our own. */
  sense?: number;
  text?: string;
  doubt: boolean;
  /** The words it may be, when it is doubtful. */
  family?: readonly number[];
  /** A number's word: taken also where it is written with kanji. */
  written?: true;
}

const DIGITS = '一二三四五六七八九';
const UNITS: Readonly<Record<string, number>> = { 十: 10, 百: 100, 千: 1000 };
export const halfWidth = (text: string): string => text.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

/** 12, １２, 十二, 三百: the number a text is; null when it is none. */
export function numeral(text: string): number | null {
  const plain = halfWidth(text);
  if (/^\d{1,8}$/.test(plain)) return Number(plain);
  if (!/^[一二三四五六七八九十百千]+$/.test(plain)) return null;
  let total = 0;
  let digit = 0;
  for (const c of plain) {
    const unit = UNITS[c];
    if (unit) {
      total += (digit || 1) * unit;
      digit = 0;
    } else digit = DIGITS.indexOf(c) + 1;
  }
  return total + digit;
}

/** 1 to 99 in kanji. */
export function kanjiNumeral(n: number): string {
  const tens = Math.floor(n / 10);
  return `${tens > 1 ? DIGITS[tens - 1] : ''}${tens > 0 ? '十' : ''}${n % 10 ? DIGITS[(n % 10) - 1] : ''}`;
}

const NUMBER = '[0-9０-９一二三四五六七八九十百千万何数]';
const joined = (a: Piece | undefined, b: Piece | undefined): boolean => !!a && !!b && a.start + a.text.length === b.start;
/** The text written right before the piece at `i`, without a gap. */
function before(pieces: readonly Piece[], i: number): string {
  let text = '';
  for (let at = i - 1; at >= 0 && joined(pieces[at], pieces[at + 1]) && pieces[at].kind !== 'punctuation'; at--) text = pieces[at].text + text;
  return text;
}
const nextOf = (pieces: readonly Piece[], i: number): Piece | undefined => (joined(pieces[i], pieces[i + 1]) ? pieces[i + 1] : undefined);
const headword = (piece: Piece | undefined): string => (piece?.kind === 'word' ? piece.match.word.word : '');

const MONTH = new RegExp(`(?:${NUMBER}|毎|先|今|来)月$`);
const DURATION = new RegExp(`${NUMBER}(?:分|日|年|時間|週間|か月|ヶ月|ヵ月|秒)(?:間|ほど|くらい|ぐらい)?$`);
const COUNTED = new RegExp(`${NUMBER}(?:回|度|人|日|つ|本|枚|匹|個|冊|杯|台|年|週間|か月)$`);
const DATE_WORDS = /^(?:朝|夜|午前|午後|予定|約束|日付|試合|会議|テスト)$/;
const DAY_COUNT = /^(?:後|前|間|ぶり|ほど|くらい|ぐらい|かかる|掛かる|以上|目)$/;
const MINUTE_VERBS = /^(?:掛かる|待つ|歩く|遅れる)$/;
const MINUTE_WORDS = /^(?:前|後|間|ほど|くらい|ぐらい|だけ)$/;
const MOVING = /^(?:行く|着く|帰る|来る|終わる|走る|歩く|できる|出来る)$/;
const ENOUGH_NEXT = /^(?:な|に|だ|です|じゃない|すぎ)/;
const ENOUGH_STEP = /^(?:な:|に:|だ:|で:|すぎる|Polite|Negative)/;

const candidates = (piece: WordPiece): WordMatch[] => [piece.match, ...piece.alternatives];
const meaning = (word: Word, fits: RegExp): number => word.senses.findIndex((s) => s.glosses.some((g) => fits.test(g)));

const TSUITACHI = 222504001;
const ICHINICHI = 157626000;
const JUPPUN = 133507001;
const ENOUGH = 133508000;
const THIRDS = 130157000;
const ONE_MINUTE = 116629001;
const ONE_TENTH = 116627000;
const AFTER = 214763000;

/** 一日 at the first of a month, or one day. */
function firstDay(pieces: readonly Piece[], i: number): Decision {
  const month = MONTH.test(before(pieces, i));
  return { id: month ? TSUITACHI : ICHINICHI, sense: month ? 0 : undefined, doubt: false, written: true };
}

/** 二日: the second of the month, or two days. */
function days(pieces: readonly Piece[], i: number, piece: WordPiece): Decision {
  const [next, after] = [nextOf(pieces, i), pieces[i + 2]];
  const said = next?.text ?? '';
  const date = meaning(piece.match.word, /day of the month/);
  const count = meaning(piece.match.word, /days$/);
  const as = (sense: number): Decision => (sense < 0 ? { doubt: true } : { id: piece.match.word.id, sense, doubt: false });
  if (MONTH.test(before(pieces, i))) return as(date);
  if (DAY_COUNT.test(said) || DAY_COUNT.test(headword(next)) || /^(?:で|以上|も)/.test(said)) return as(count);
  if ((said === 'に' && /^(?:会う|逢う|生まれる)$/.test(headword(after))) || said.startsWith('生まれ') || (said === 'の' && DATE_WORDS.test(after?.text ?? ''))) return as(date);
  return { doubt: true };
}

/** 十分 "ten minutes" (じゅっぷん) or "enough" (じゅうぶん). */
function tenMinutes(pieces: readonly Piece[], i: number, piece: WordPiece): Decision {
  const next = nextOf(pieces, i);
  const said = next?.text ?? '';
  const earlier = before(pieces, i);
  const last = pieces[i - 1];
  const minutes =
    MINUTE_VERBS.test(headword(next)) ||
    MINUTE_WORDS.test(said) ||
    (said === 'で' && MOVING.test(headword(pieces[i + 2]))) ||
    /時$/.test(earlier) ||
    last?.text === 'まで' ||
    last?.text === 'から';
  // 駅まで歩いて十分です
  if (/(?:歩いて|走って)$/.test(earlier)) return { id: JUPPUN, doubt: false, written: true };
  const enough = ENOUGH_NEXT.test(said) || piece.match.steps.some((s) => ENOUGH_STEP.test(s)) || /(?:もう|これで)$/.test(earlier);
  if (minutes === enough) return { doubt: true, family: [ENOUGH, JUPPUN] };
  return { id: minutes ? JUPPUN : ENOUGH, doubt: false, written: true };
}

/** 三分: minutes, unless a fraction of one or two (三分の一). */
function parts(pieces: readonly Piece[], i: number, piece: WordPiece, n: number): Decision | null {
  const next = nextOf(pieces, i);
  const fraction = next?.text === 'の' && /^[一二1１2２]/.test(pieces[i + 2]?.text ?? '') && !/^[一二1１2２][日月年時分人回番]/.test(pieces[i + 2]?.text ?? '');
  // in digits it is a time: 10分 is never じゅうぶん
  const digits = /\d/.test(halfWidth(piece.text));
  if (n === 10) return !digits ? tenMinutes(pieces, i, piece) : fraction ? { doubt: true } : { id: JUPPUN, doubt: false, written: true };
  if (n === 1) {
    const tenth = next?.text === 'の' && headword(pieces[i + 2]) === '隙';
    return { id: tenth ? ONE_TENTH : ONE_MINUTE, doubt: false, written: true };
  }
  if (fraction) {
    const part = n === 3 ? THIRDS : candidates(piece).find((m) => meaning(m.word, /divid|quarter|halving/) >= 0)?.word.id;
    return part ? { id: part, doubt: false, written: true } : { doubt: true };
  }
  const minute = candidates(piece).find((m) => meaning(m.word, /minutes?$/) >= 0);
  return minute ? { id: minute.word.id, sense: meaning(minute.word, /minutes?$/), doubt: false, written: true } : { doubt: true };
}

/** What the number around the word at `i` says of it; null when no rule is about it. */
export function decideNumber(pieces: readonly Piece[], i: number): Decision | null {
  const piece = pieces[i];
  if (piece?.kind !== 'word') return null;
  const text = halfWidth(piece.text);
  if (/^(?:一|1)日$/.test(text)) return firstDay(pieces, i);
  const day = /^(.+)日$/.exec(text);
  if (day && (numeral(day[1]) ?? 0) > 1) return days(pieces, i, piece);
  const minute = /^(.+?)分(?:だ|な|に|で|すぎる|です|じゃない)?$/.exec(text);
  const n = minute ? numeral(minute[1]) : null;
  if (n !== null && n <= 10) return parts(pieces, i, piece, n);
  const earlier = before(pieces, i);
  if (piece.text === '後' && DURATION.test(earlier)) return { id: AFTER, doubt: false, written: true };
  if (piece.text === '前' && DURATION.test(earlier)) {
    const sense = meaning(piece.match.word, /^(?:ago$|earlier)/);
    return sense < 0 ? { doubt: true } : { id: piece.match.word.id, sense, doubt: false };
  }
  // the database keeps six meanings a word, and "-th" may not be among them
  if (piece.text === '目' && COUNTED.test(earlier)) return { text: '-th (ordinal)', doubt: true };
  if (piece.text === '半' && /時$/.test(earlier)) {
    const sense = meaning(piece.match.word, /half[- ]past/);
    return sense < 0 ? null : { id: piece.match.word.id, sense, doubt: false };
  }
  return null;
}

// ---- reading a number with its counter ----

const COUNTING = new Map<string, Counter>([...DURATIONS, ...COUNTERS].filter((c) => c.symbol !== '日').map((c) => [c.symbol, c]));

/** The ways to say `n` of a counter, the usual one first, each as [number, counter]; null when the tables have none. */
function said(n: number, symbol: string): [string, string][] | null {
  const split = (full: string, size: number): [string, string] => [full.slice(0, -size), full.slice(-size)];
  if (symbol === '百' || symbol === '千') return n >= 1 && n <= 9 ? [split(numberReading(n * UNITS[symbol]), symbol === '百' ? 3 : 2)] : null;
  if (symbol === '時') return n >= 1 && n <= 12 ? [split(hourReading(n), 1)] : null;
  if (symbol === '時半') return n >= 1 && n <= 12 ? [[hourReading(n).slice(0, -1), 'じはん']] : null;
  if (symbol === '分') return n >= 1 && n <= 59 ? [split(minuteReading(n), 2)] : null;
  if (symbol === '月') return n >= 1 && n <= 12 ? [split(MONTHS[n - 1], 2)] : null;
  if (symbol === '円') return [[n % 10 === 4 ? numberReading(n).replace(/よん$/, 'よ') : numberReading(n), 'えん']];
  const counter = COUNTING.get(symbol);
  if (!counter || n < 1) return null;
  const size = counter.reading.length;
  if (n <= 10) return counter.readings[n - 1].map((r) => split(r, size));
  if (n === 100 && counter.symbol === '回') return [['ひゃっ', 'かい']];
  // beyond ten it ends as its last figure does
  if (n >= 100) return null;
  return counter.readings[(n % 10 || 10) - 1].map((r) => {
    const [head, tail] = split(r, size);
    return [`${numberReading(n - (n % 10 || 10))}${head}`, tail];
  });
}

/** 何 with a counter whose sound changes after it; the others are said as they are. */
const HOW_MANY: Readonly<Record<string, string>> = { 分: 'ぷん', 本: 'ぼん', 杯: 'ばい', 匹: 'びき', 百: 'びゃく', 千: 'ぜん', 階: 'がい', 軒: 'げん', 足: 'ぞく', 羽: 'わ' };

const read = (piece: Piece): string => ('furigana' in piece ? piece.furigana.map((f) => f.reading || f.text).join('') : piece.text);
const KANJI = /\p{Script=Han}/u;
const reading = <T extends Piece>(piece: T, kana: string): T =>
  piece.kind === 'punctuation' || !KANJI.test(piece.text) ? piece : { ...piece, furigana: [{ text: piece.text, reading: kana }] };

/**
 * The pieces with numbers and their counters read as they are said together: 百 + 回 ひゃっ・かい, 九 + 時半 く・じはん.
 * Only a number and a counter that are pieces of their own; a longer word (一人, 三日月) is left as it is.
 */
export function settleNumbers(pieces: readonly Piece[]): Piece[] {
  const out = pieces.map((piece): Piece => {
    // 2日, １０分, 四分 (the entry is spelled ４分): read as the entry is
    if (piece.kind === 'word' && /^[0-9０-９一二三四五六七八九十]+[日分]/.test(piece.text) && piece.match.word.word !== piece.text && piece.match.steps.length === 0) {
      return { ...piece, furigana: [{ text: piece.text, reading: piece.match.word.reading }] };
    }
    return piece;
  });
  for (let i = 1; i < out.length; i++) {
    const [first, counter] = [out[i - 1], out[i]];
    if (counter.kind !== 'word' || !joined(first, counter) || counter.match.steps.length > 0) continue;
    if (first.text === '何' && Object.hasOwn(HOW_MANY, counter.text)) {
      out[i - 1] = reading(first, 'なん');
      out[i] = reading(counter, HOW_MANY[counter.text]);
      continue;
    }
    const n = numeral(first.text);
    const ways = n === null ? null : said(n, counter.text);
    if (!ways) continue;
    const now = (KANJI.test(first.text) ? read(first) : '') + read(counter);
    // 三階 is さんがい first, as on the counters page; しち or なな stays as the dictionary has it
    const known = n === 3 ? undefined : ways.find(([a, b]) => (KANJI.test(first.text) ? a + b : b) === now);
    const [a, b] = known ?? ways[0];
    // 六百 + 円: 百 was read with its 六
    if (!(/^[百千]$/.test(first.text) && joined(out[i - 2], first) && numeral(out[i - 2].text) !== null)) out[i - 1] = reading(first, a);
    out[i] = reading(counter, b);
  }
  // 七分, 九分: no entry says minutes; the reading is still a time
  return out.map((piece) => {
    const part = piece.kind === 'word' ? /^([二四五六七八九])分$/.exec(piece.text) : null;
    if (!part || piece.kind !== 'word' || candidates(piece).some((m) => meaning(m.word, /minutes?$/) >= 0)) return piece;
    return reading(piece, minuteReading(numeral(part[1]) as number));
  });
}
