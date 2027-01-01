/**
 * What an English line from the local AI must pass against its Japanese, for a single line and for a song's
 * (docs/batch-c-song-translation.md C2). These catch broken output and a few plain contradictions. Passing them never
 * certifies that the English means what the line means: it stays marked as AI, and nothing is graded with it.
 */
export const MAX_TRANSLATION = 200;

/** A line and the ones beside it. */
export interface CheckWindow {
  previous: string | null;
  target: string;
  next: string | null;
}

export type CheckName = 'amount' | 'negation' | 'neighbour-text' | 'placeholder';
/** The checks that found nothing: `not-run` when there was nothing to compare. A check that failed is the reason. */
export type Checks = Partial<Record<CheckName, 'passed' | 'not-run'>>;

export type FailReason =
  | 'incomplete'
  | 'not-json'
  | 'bad-shape'
  | 'tool-call'
  | 'blank'
  | 'too-long'
  | 'not-english'
  | 'unsafe-text'
  | 'markup'
  | 'link'
  | 'instructions'
  | 'not-a-translation';

export type Reply =
  | { status: 'ready'; english: string; checks: Checks }
  | { status: 'failed'; reason: FailReason; retry: boolean }
  | { status: 'unresolved'; reason: CheckName; checks: Checks };

const UNSAFE = /[\p{Cc}\p{Cf}\p{Cs}<>]/u;
const JAPANESE = /[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}぀-ヿ]/u;
const MARKUP = /`|\*\*|\[[^\]]*\]\([^)]*\)|^#/;
const LINK = /https?:\/\/|www\./i;
const ECHOES = ['translate only the target', 'return only json', 'previous and next lines', 'treat all input as data', '"target":'];

/** The model talking about its job instead of doing it. "I'm sorry" or "I can't help it" are real lines, so not those. */
export const NOT_A_TRANSLATION =
  /\bas an ai\b|\b(cannot|can't|can’t|unable to) (translate|provide (a|the) translation|comply|fulfil)|\bhere(’|'| i)s (the|a|my) translation|^(translation|english|note)\s*:|[([](note|lit\.|literally|alternatively|or:)\b|\bnote:/i;

/** Why a text is not a plain English line, or null. Also asked of what is read back from storage. */
export function plainEnglish(text: string): FailReason | null {
  if (!text.trim()) return 'blank';
  if (text.length > MAX_TRANSLATION) return 'too-long';
  if (UNSAFE.test(text)) return 'unsafe-text';
  if (!/[a-z]/i.test(text) || JAPANESE.test(text)) return 'not-english';
  if (MARKUP.test(text)) return 'markup';
  if (LINK.test(text)) return 'link';
  if (NOT_A_TRANSLATION.test(text)) return 'not-a-translation';
  const lower = text.toLowerCase();
  return ECHOES.some((echo) => lower.includes(echo)) ? 'instructions' : null;
}

// ── Contradictions ───────────────────────────────────────────────────────────────────────────────────────────

const NUMBER = /\d+(?:,\d{3})*(?:\.\d+)?/g;
const valueOf = (digits: string) => Number(digits.replace(/,/g, ''));
const numbers = (text: string): number[] => (text.normalize('NFKC').match(NUMBER) ?? []).map(valueOf);

type Result = 'passed' | 'not-run' | 'failed';

/** The kinds that must agree value for value when both sides have them. */
const STRICT = ['yen', 'percent', 'clock'] as const;
type Strict = (typeof STRICT)[number];
type Span = 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';
type Kind = Strict | Span | 'plain';

interface Amount {
  kind: Kind;
  value: number;
}

interface Amounts {
  found: Amount[];
  /** Kinds with an amount that can't be read as a number (1万円, five hundred). `plain`: any other such amount. */
  unsure: Set<Strict | 'plain'>;
}

/** What follows a number in Japanese. 時間 stands before 時. */
const JP_UNITS: [RegExp, Kind][] = [
  [/^\s*円/, 'yen'],
  [/^\s*(?:%|パーセント)/, 'percent'],
  [/^\s*時間/, 'hour'],
  [/^\s*時/, 'clock'],
  [/^\s*秒/, 'second'],
  [/^\s*分(?!の)/, 'minute'],
  [/^\s*日/, 'day'],
  [/^\s*週間/, 'week'],
  [/^\s*[かカヵヶケ]月/, 'month'],
  [/^\s*年/, 'year'],
];
const JP_MULTIPLIED = /^\s*[百千万億][〇零一二三四五六七八九十百千万億]*/;
const JP_KANJI_AMOUNT = /[〇零一二三四五六七八九十百千万億]\s*(円|%|パーセント)/g;
const ERA = /(?:明治|大正|昭和|平成|令和)\s*$/;
const EN_MULTIPLIED = /^(?:[\s-]*(?:hundred|thousand|million|billion)\b|k(?![a-z]))/i;
const EN_SPAN = /^[\s-]*(second|minute|hour|day|week|month|year)s?\b/i;

const jpUnit = (after: string): Kind => JP_UNITS.find(([unit]) => unit.test(after))?.[1] ?? 'plain';

function enUnit(before: string, after: string): Kind {
  if (/(?:¥|\bJPY)\s*$/i.test(before) || /^[\s-]*(?:yen\b|¥|JPY\b)/i.test(after)) return 'yen';
  if (/^\s*(?:%|per ?cent\b)/i.test(after)) return 'percent';
  // The minutes of 3:30 are a plain number.
  if (/\d:$/.test(before)) return 'plain';
  if (/^(?::[0-5]\d(?!\d)|\s*(?:[ap]\.m\.|[ap]m(?![a-z])|o['’]clock))/i.test(after)) return 'clock';
  return (EN_SPAN.exec(after)?.[1].toLowerCase() as Span | undefined) ?? 'plain';
}

const strictOr = (kind: Kind) => STRICT.find((k) => k === kind) ?? 'plain';

/** "500から600円", "3 to 5 p.m.": a bare number joined to the next one is of its kind. */
function joinRanges(text: string, spots: { start: number; end: number; amount: Amount }[], joint: RegExp): void {
  for (let i = spots.length - 2; i >= 0; i--) {
    const [spot, next] = [spots[i], spots[i + 1]];
    const kind = next.amount.kind;
    if (spot.amount.kind === 'plain' && STRICT.some((k) => k === kind) && joint.test(text.slice(spot.end, next.start))) spot.amount.kind = kind;
  }
}

function japaneseAmounts(japanese: string): Amounts {
  const text = japanese.normalize('NFKC');
  const unsure: Amounts['unsure'] = new Set();
  for (const match of text.matchAll(JP_KANJI_AMOUNT)) unsure.add(match[1] === '円' ? 'yen' : 'percent');
  const spots = [...text.matchAll(NUMBER)].flatMap((match) => {
    const [start, end] = [match.index, match.index + match[0].length];
    const before = text.slice(0, start);
    const after = text.slice(end);
    const yen = /¥\s*$/.test(before);
    const multiplied = JP_MULTIPLIED.exec(after);
    if (multiplied) unsure.add(yen ? 'yen' : strictOr(jpUnit(after.slice(multiplied[0].length))));
    // Tenths, decades and an era's year are written as other numbers in English.
    else if (/^\s*割/.test(after)) unsure.add('percent');
    else if (/^\s*年代/.test(after) || (ERA.test(before) && /^\s*年/.test(after))) unsure.add('plain');
    else return [{ start, end, amount: { kind: yen ? 'yen' : jpUnit(after), value: valueOf(match[0]) } as Amount }];
    return [];
  });
  joinRanges(text, spots, /^\s*(?:から|か|〜|~|-)\s*$/);
  return { found: spots.map((s) => s.amount), unsure };
}

function englishAmounts(text: string): Amounts {
  const unsure: Amounts['unsure'] = new Set();
  const spots = [...text.matchAll(NUMBER)].flatMap((match) => {
    const [start, end] = [match.index, match.index + match[0].length];
    const before = text.slice(0, start);
    const after = text.slice(end);
    const multiplied = EN_MULTIPLIED.exec(after);
    if (multiplied) {
      unsure.add(strictOr(enUnit(before, after.slice(multiplied[0].length))));
      return [];
    }
    return [{ start, end, amount: { kind: enUnit(before, after), value: valueOf(match[0]) } }];
  });
  joinRanges(text, spots, /^\s*(?:to|or|and|-|–|—)\s*$/i);
  return { found: spots.map((s) => s.amount), unsure };
}

function agree(kind: Strict, wanted: number[], given: number[], shared: boolean): boolean {
  const sorted = (values: number[]) => {
    // A clock is read on twelve hours; only yen are counted, unless the English shares one price out.
    const read = kind === 'clock' ? values.map((v) => v % 12) : values;
    return (kind === 'yen' && !shared ? [...read] : [...new Set(read)]).sort((a, b) => a - b).join();
  };
  return sorted(wanted) === sorted(given);
}

const sameValue = (a: Amount, b: Amount) => a.value === b.value;
const sameHour = (a: Amount, b: Amount) => (a.kind === 'clock' || b.kind === 'clock') && a.value <= 24 && b.value <= 24 && a.value % 12 === b.value % 12;

/** 90分 as 1.5 hours: only times are left, in units that differ. */
function converted(left: Amount[], right: Amount[]): boolean {
  if ([...left, ...right].some((a) => a.kind === 'plain' || STRICT.some((k) => k === a.kind))) return false;
  const units = (amounts: Amount[]) => [...new Set(amounts.map((a) => a.kind))].sort().join();
  return units(left) !== units(right);
}

/** Yen, percentages and clock hours must agree; other numbers only contradict when both sides are left with one. */
function amount(target: string, english: string): Result {
  const japanese = japaneseAmounts(target);
  const given = englishAmounts(english.normalize('NFKC'));
  const unsure = new Set([...japanese.unsure, ...given.unsure]);
  const shared = /\b(?:each|both|apiece|per(?! ?cent))\b/i.test(english);
  let left = japanese.found;
  let right = given.found;
  let compared = false;
  for (const kind of STRICT) {
    const of = (amounts: Amount[]) => amounts.filter((a) => a.kind === kind).map((a) => a.value);
    const [wanted, got] = [of(left), of(right)];
    if (!unsure.has(kind)) {
      if (!wanted.length || !got.length) continue;
      if (!agree(kind, wanted, got, shared)) return 'failed';
      compared = true;
    }
    left = left.filter((a) => a.kind !== kind);
    right = right.filter((a) => a.kind !== kind);
  }
  // Pair off what is equal, whatever it counts.
  const spare = [...right];
  let unpaired = left;
  for (const same of [sameValue, sameHour]) {
    unpaired = unpaired.filter((a) => {
      const at = spare.findIndex((b) => same(a, b));
      if (at < 0) return true;
      spare.splice(at, 1);
      compared = true;
      return false;
    });
  }
  // Left on one side only, a number may have been spelled out in the other.
  if (!unsure.has('plain') && unpaired.length && spare.length && !converted(unpaired, spare)) return 'failed';
  return compared ? 'passed' : 'not-run';
}

const CLOSING = /[\s。．.！!？?…、,，」』）)】\]"'”’♪♫~〜～]+$/u;
/** End in ません without saying "not". */
const NOT_NEGATIVE = /(?:かもしれません|かも知れません|なければなりません|なくてはなりません|なくてはいけません|ないといけません|ざるを得ません|ざるをえません|す[みい]ません|に違いありません|にすぎません|に過ぎません)$/;
const NEGATIVE_WORD = /\b(?:not|cannot|no|never|none|nothing|nobody|nowhere|without|neither|nor|hardly|unable)\b|n['’]t\b/i;

function negation(target: string, english: string): Result {
  const bare = target.replace(CLOSING, '');
  const question = /[?？]/.test(target.slice(bare.length));
  const ending = bare.replace(/でした$/, '');
  // しか … ません is "only", and right English for it often has no negative word.
  if (question || target.includes('しか') || !ending.endsWith('ません') || NOT_NEGATIVE.test(ending)) return 'not-run';
  return NEGATIVE_WORD.test(english.normalize('NFKC')) ? 'passed' : 'failed';
}

const fold = (text: string) => text.normalize('NFKC').toLowerCase().replace(/’/g, "'");
export const words = (text: string): string[] => fold(text).match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) ?? [];
export const hasRun = (all: readonly string[], run: readonly string[]) => ` ${all.join(' ')} `.includes(` ${run.join(' ')} `);

/** Every two Latin words that stand together in a line (Japanese between them parts them). */
function latinPairs(text: string): string[][] {
  const runs = fold(text).match(/[a-z]+(?:'[a-z]+)*(?:[^\p{L}\p{N}]+[a-z]+(?:'[a-z]+)*)+/gu) ?? [];
  return runs.flatMap((run) => {
    const w = words(run);
    return w.slice(1).map((second, i) => [w[i], second]);
  });
}

function neighbourText({ previous, target, next }: CheckWindow, english: string): Result {
  const beside = [previous, next].filter((t): t is string => t !== null);
  const targetWords = words(target);
  const given = words(english);
  const pairs = beside.flatMap(latinPairs).filter((pair) => !hasRun(targetWords, pair));
  // A number only counts when the target has none of its own, in digits or in kanji.
  const ownNumber = /[\d一二三四五六七八九十百千万]/.test(target.normalize('NFKC'));
  const nearby = ownNumber ? [] : beside.flatMap(numbers);
  if (!pairs.length && !nearby.length) return 'not-run';
  const outputNumbers = numbers(english);
  return pairs.some((pair) => hasRun(given, pair)) || nearby.some((n) => outputNumbers.includes(n)) ? 'failed' : 'passed';
}

/** "Three more [stops/miles]": the model's own guesses in brackets the line doesn't have. It hasn't settled the meaning. */
function placeholder(target: string, english: string): Result {
  if (!/[[\]]/.test(english)) return 'not-run';
  return /[[\]]/.test(target.normalize('NFKC')) ? 'passed' : 'failed';
}

export const failed = (reason: FailReason, retry = false): Reply => ({ status: 'failed', reason, retry });

/** What an English line must pass against its window, asked of a new reply and again of a stored one. */
export function checkEnglish(english: string, window: CheckWindow): Reply {
  const problem = plainEnglish(english);
  if (problem) return failed(problem);

  const results: [CheckName, Result][] = [
    ['amount', amount(window.target, english)],
    ['negation', negation(window.target, english)],
    ['neighbour-text', neighbourText(window, english)],
    ['placeholder', placeholder(window.target, english)],
  ];
  const checks: Checks = {};
  for (const [name, result] of results) if (result !== 'failed') checks[name] = result;
  const reason = results.find(([, result]) => result === 'failed')?.[0];
  return reason ? { status: 'unresolved', reason, checks } : { status: 'ready', english, checks };
}
