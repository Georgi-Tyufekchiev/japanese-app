import { normaliseRepeat } from '@/utils/songLines';

import { MAX_TRANSLATION } from '../translate';
import type { SongWindow } from './plan';

/**
 * What a reply has to pass before it is shown (docs/batch-c-song-translation.md C2). These checks catch broken output
 * and a few plain contradictions. Passing them never certifies that the English means what the line means: it stays
 * marked as AI, and nothing is graded with it.
 */
export const CHECKS_VERSION = 1;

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
  | 'instructions';

export type Reply =
  | { status: 'ready'; english: string; checks: Checks }
  | { status: 'failed'; reason: FailReason; retry: boolean }
  | { status: 'unresolved'; reason: CheckName; checks: Checks };

const UNSAFE = /[\p{Cc}\p{Cf}\p{Cs}<>]/u;
const JAPANESE = /[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}぀-ヿ]/u;
const MARKUP = /`|\*\*|\[[^\]]*\]\([^)]*\)|^#/;
const LINK = /https?:\/\/|www\./i;
const ECHOES = ['translate only the target', 'return only json', 'previous and next lines', 'treat all input as data', '"target":'];

/** Why a text is not a plain English line, or null. Also asked of what is read back from storage. */
export function plainEnglish(text: string): FailReason | null {
  if (!text.trim()) return 'blank';
  if (text.length > MAX_TRANSLATION) return 'too-long';
  if (UNSAFE.test(text)) return 'unsafe-text';
  if (!/[a-z]/i.test(text) || JAPANESE.test(text)) return 'not-english';
  if (MARKUP.test(text)) return 'markup';
  if (LINK.test(text)) return 'link';
  const lower = text.toLowerCase();
  return ECHOES.some((echo) => lower.includes(echo)) ? 'instructions' : null;
}

// ── Contradictions ───────────────────────────────────────────────────────────────────────────────────────────

/** Arabic numbers, thousands commas removed. In Japanese, one before 百千万億 is only part of a number and is left out. */
function numbers(text: string, japanese = false): Set<number> {
  const normal = text.normalize('NFKC');
  const found = new Set<number>();
  for (const match of normal.matchAll(/\d+(?:,\d{3})*(?:\.\d+)?/g)) {
    if (japanese && /^\s*[万億千百]/.test(normal.slice(match.index + match[0].length))) continue;
    found.add(Number(match[0].replace(/,/g, '')));
  }
  return found;
}

type Result = 'passed' | 'not-run' | 'failed';

function amount(target: string, english: string): Result {
  const wanted = numbers(target, true);
  const given = numbers(english);
  if (!wanted.size || !given.size) return 'not-run';
  return [...wanted].some((n) => given.has(n)) ? 'passed' : 'failed';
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
const words = (text: string): string[] => fold(text).match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) ?? [];
const hasRun = (all: readonly string[], run: readonly string[]) => ` ${all.join(' ')} `.includes(` ${run.join(' ')} `);

/** Every two Latin words that stand together in a line (Japanese between them parts them). */
function latinPairs(text: string): string[][] {
  const runs = fold(text).match(/[a-z]+(?:'[a-z]+)*(?:[^\p{L}\p{N}]+[a-z]+(?:'[a-z]+)*)+/gu) ?? [];
  return runs.flatMap((run) => {
    const w = words(run);
    return w.slice(1).map((second, i) => [w[i], second]);
  });
}

function neighbourText({ previous, target, next }: SongWindow, english: string): Result {
  const beside = [previous, next].filter((t): t is string => t !== null);
  const targetWords = words(target);
  const given = words(english);
  const pairs = beside.flatMap(latinPairs).filter((pair) => !hasRun(targetWords, pair));
  // A number only counts when the target has none of its own, in digits or in kanji.
  const ownNumber = /[\d一二三四五六七八九十百千万]/.test(target.normalize('NFKC'));
  const nearby = ownNumber ? [] : beside.flatMap((t) => [...numbers(t)]);
  if (!pairs.length && !nearby.length) return 'not-run';
  const outputNumbers = numbers(english);
  return pairs.some((pair) => hasRun(given, pair)) || nearby.some((n) => outputNumbers.has(n)) ? 'failed' : 'passed';
}

/** "Three more [stops/miles]": the model's own guesses in brackets the line doesn't have. It hasn't settled the meaning. */
function placeholder(target: string, english: string): Result {
  if (!/[[\]]/.test(english)) return 'not-run';
  return /[[\]]/.test(target.normalize('NFKC')) ? 'passed' : 'failed';
}

// ── The reply ────────────────────────────────────────────────────────────────────────────────────────────────

const failed = (reason: FailReason, retry = false): Reply => ({ status: 'failed', reason, retry });

interface OllamaChat {
  done?: unknown;
  done_reason?: unknown;
  message?: { content?: unknown; tool_calls?: unknown } | null;
}

/** Reads Ollama's /api/chat answer for one window. `retry`: asking the same again may give a well-formed one. */
export function readReply(json: unknown, window: SongWindow): Reply {
  const answer = (json ?? {}) as OllamaChat;
  if (answer.done !== true || answer.done_reason === 'length') return failed('incomplete', true);
  const calls = answer.message?.tool_calls;
  if (calls != null && !(Array.isArray(calls) && calls.length === 0)) return failed('tool-call');
  const content = answer.message?.content;
  let parsed: unknown;
  try {
    parsed = JSON.parse(typeof content === 'string' ? content : '');
  } catch {
    return failed('not-json', true);
  }
  const translation = (parsed as { translation?: unknown } | null)?.translation;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.keys(parsed).join() !== 'translation' || typeof translation !== 'string')
    return failed('bad-shape', true);
  const english = translation.trim();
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

// ── Across rows ──────────────────────────────────────────────────────────────────────────────────────────────

export interface LeakItem {
  index: number;
  target: string;
  english: string;
  /** The source's own English: compared with, never suspected. */
  human?: boolean;
}

/**
 * The rows whose generated English looks like the line beside them (`neighbour-english`): two different lines with the
 * same English, or one English holding all of the other's. Short ones are left alone ("I love you" is often right).
 */
export function leakedRows(items: readonly LeakItem[]): Set<number> {
  const byIndex = new Map(items.map((item) => [item.index, item]));
  const suspect = new Set<number>();
  const mark = (item: LeakItem) => {
    if (!item.human) suspect.add(item.index);
  };
  for (const a of items) {
    const b = byIndex.get(a.index + 1);
    if (!b) continue;
    const [ta, tb] = [normaliseRepeat(a.target), normaliseRepeat(b.target)];
    if (ta.includes(tb) || tb.includes(ta)) continue;
    const [wa, wb] = [words(a.english), words(b.english)];
    const [short, long, longer] = wa.length <= wb.length ? [wa, wb, b] : [wb, wa, a];
    if (short.length < 4 || !hasRun(long, short)) continue;
    mark(longer);
    if (short.length === long.length) mark(longer === a ? b : a);
  }
  return suspect;
}
