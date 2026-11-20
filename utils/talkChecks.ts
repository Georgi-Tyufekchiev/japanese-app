import { normalizeHeard } from './speakingTest';

/**
 * The code's checks on the conversation partner's turns (docs/speaking.md 3.3, the speaking test): the AI talks, the
 * code checks. A turn that fails is asked for again (at most `TALK_RETRIES` times), naming what was wrong. Pure.
 */

/** A partner turn is asked for again at most this many times; the last attempt is kept even when it fails. */
export const TALK_RETRIES = 2;

export type ReplyProblem =
  | { kind: 'empty' }
  /** Latin letters: English or romaji. */
  | { kind: 'latin' }
  /** The turn (or its question) says again what the partner already said. */
  | { kind: 'repeat'; line: string }
  /** The turn says back the learner's last line. */
  | { kind: 'echo' }
  /** Grammar from lessons after the learner's: the pattern names. */
  | { kind: 'grammar'; patterns: string[] };

export interface ReplyPattern {
  name: string;
  /** Its Minna no Nihongo lesson; null when the book doesn't teach it (not checked). */
  lesson: number | null;
}

export interface PartnerReply {
  /** The whole turn as shown. */
  text: string;
  /** Its question, when the model gave one apart. */
  question: string;
}

export interface ReplyContext {
  /** The partner's earlier turns, oldest first. */
  partner: readonly PartnerReply[];
  /** The learner's last line; null at the start. */
  learner: string | null;
  /** The grammar the reply uses (`linePatterns`). */
  patterns: readonly ReplyPattern[];
  /** The learner's lesson; null: no ceiling. */
  lesson: number | null;
}

const LATIN = /[A-Za-z]/;

/** Shorter than this (normalized), a line is too short to count as said again (はい, そうですか). */
const REPEAT_MIN = 4;
const ECHO_MIN = 5;
/** Share of the learner's character pairs found in the reply for it to count as saying their line back. */
const ECHO_SHARE = 0.75;

const pairs = (text: string): string[] => Array.from({ length: Math.max(0, text.length - 1) }, (_, i) => text.slice(i, i + 2));

/** Whether `reply` holds most of `line` (character pairs, so a dropped particle still counts). */
export function echoes(reply: string, line: string): boolean {
  const said = normalizeHeard(line);
  if (said.length < ECHO_MIN) return false;
  const heard = normalizeHeard(reply);
  const own = pairs(said);
  return own.filter((pair) => heard.includes(pair)).length / own.length >= ECHO_SHARE;
}

/** Whether one says the other again: the same, or one held whole in the other (both long enough). */
function repeats(a: string, b: string): boolean {
  const x = normalizeHeard(a);
  const y = normalizeHeard(b);
  if (x === '' || y === '') return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= REPEAT_MIN && long.includes(short);
}

/** What is wrong with a partner turn, if anything (none: it can be shown). */
export function replyProblems(reply: PartnerReply, context: ReplyContext): ReplyProblem[] {
  if (normalizeHeard(reply.text) === '') return [{ kind: 'empty' }];
  const problems: ReplyProblem[] = [];
  if (LATIN.test(reply.text.normalize('NFKC'))) problems.push({ kind: 'latin' });
  const question = reply.question || reply.text;
  const before = context.partner.find(
    (p) => repeats(reply.text, p.text) || repeats(question, p.question || p.text) || (p.question !== '' && repeats(question, p.text)),
  );
  if (before) problems.push({ kind: 'repeat', line: before.question || before.text });
  if (context.learner !== null && echoes(reply.text, context.learner)) problems.push({ kind: 'echo' });
  const ceiling = context.lesson;
  if (ceiling !== null) {
    const later = [...new Set(context.patterns.filter((p) => p.lesson !== null && p.lesson > ceiling).map((p) => p.name))];
    if (later.length > 0) problems.push({ kind: 'grammar', patterns: later });
  }
  return problems;
}

/** Short names for the line's test info and the shared transcript: "English", "repeat", "echo", "grammar 〜ている". */
export function problemLabel(problem: ReplyProblem): string {
  switch (problem.kind) {
    case 'empty':
      return 'empty';
    case 'latin':
      return 'English';
    case 'repeat':
      return 'repeat';
    case 'echo':
      return 'echo';
    case 'grammar':
      return `grammar ${problem.patterns.join(' · ')}`;
  }
}

/**
 * A partner line's test info: how many times it was asked for again and why, and what is still wrong with the kept
 * attempt ("1 retry: repeat", "2 retries: English, echo · still grammar 〜ている"); null when the first attempt passed.
 */
export function attemptsNote(rejected: readonly (readonly ReplyProblem[])[], kept: readonly ReplyProblem[]): string | null {
  const parts: string[] = [];
  if (rejected.length > 0) {
    const why = [...new Set(rejected.flat().map(problemLabel))].join(', ');
    parts.push(`${rejected.length} ${rejected.length === 1 ? 'retry' : 'retries'}: ${why}`);
  }
  if (kept.length > 0) parts.push(`still ${kept.map(problemLabel).join(', ')}`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** The model's failures by code (services/nativeInput.ts and OnDeviceModel.swift), as one line each. */
export const MODEL_ERRORS: Readonly<Record<string, string>> = {
  deviceNotEligible: 'This device can’t run Apple Intelligence.',
  appleIntelligenceNotEnabled: 'Apple Intelligence is off in Settings.',
  modelNotReady: 'The model is still downloading.',
  needsIOS26: 'Needs iOS 26.',
  noFramework: 'This build has no on-device model.',
  noModule: 'Needs the installed app.',
  unavailable: 'The model isn’t available.',
  contextWindow: 'The model ran past its 4,096-token window.',
  guardrail: 'The model’s safety check stopped the answer.',
  noSession: 'The conversation ended.',
};

/** The message for a failure: the known line for its code, else the native message. */
export const modelErrorMessage = (failure: { error: string; message: string }): string => MODEL_ERRORS[failure.error] ?? failure.message;
