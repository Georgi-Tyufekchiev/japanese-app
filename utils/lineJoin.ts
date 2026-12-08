import { BA_SAID_FAST, TATTE } from './deinflect';
import type { Piece } from './sentence';

/**
 * The whole sentence across lines (docs/breakdown.md 7.7): a lyric line or a subtitle cue is often half a sentence
 * (君がいない夜を越えて). `continuesAfter` tells from a line's last piece that it is clearly unfinished;
 * `sentenceRange` finds the lines around one that make one sentence. Pure and shared; the reader's panels use it. A
 * wrong join is worse than a miss, so only forms that cannot end a sentence count (gate: line-join.parser-eval.js).
 */

/** Steps that leave a verb or adjective waiting for more: the て-form, the ます-stem, たり, conditions. */
const OPEN_STEPS: ReadonlySet<string> = new Set([
  'て-form',
  'で: … and',
  'ます-stem',
  'たり: things like …ing',
  'たら: if / when',
  'ば: if',
  ...BA_SAID_FAST,
  'なら: if',
  'ても: even if …',
  TATTE,
  'ながら: while …ing',
  'ずに: without …ing',
]);

/**
 * Particles that need something after them: the case particles and the ones that link clauses. Left out because a
 * spoken sentence can end on them: final particles (ね, よ, の, か), quote って, the adverbial ones (だけ, しか, ほど),
 * and the clause links a speaker often ends on (けど, から, のに, し: 行きたいんだけど。).
 */
const OPEN_PARTICLES: ReadonlySet<string> = new Set([
  'は', 'が', 'を', 'に', 'で', 'へ', 'と', 'や', 'まで', 'より', 'ので', 'でも', 'には', 'では', 'にも', 'とは', 'けれども',
]);

/** Conjunctions that start what follows (a line that ends on そして goes on). でも, だって, だから can stand alone. */
const OPEN_CONJUNCTIONS: ReadonlySet<string> = new Set(['そして', 'それから', 'しかし', 'つまり']);

/** A comma: the line is cut inside its sentence. */
const COMMA = /^[、，,]+$/;
/** The emphasis the breakdown joins to the word before (docs/breakdown.md 7.4). */
const EMPHASIS_END = /[っッー〜～]$/;

const isSpace = (piece: Piece) => piece.kind === 'punctuation' && /^\s+$/u.test(piece.text);

/** A verb or adjective (conjugated, or in its plain form), not a noun: 'vs' is a noun that can take する. */
const isPredicate = (piece: Piece | undefined) =>
  piece?.kind === 'word' && (piece.match.steps.length > 0 || /^(v(?!s$)|adj-i)/.test(piece.match.word.conjugation ?? ''));
const lastStep = (piece: Piece | undefined) => (piece?.kind === 'word' ? piece.match.steps[piece.match.steps.length - 1] : undefined);

/**
 * Particles whose line can still be a whole sentence, by the piece before: が after a predicate or a copula is "but",
 * which a speaker ends on to soften (行きたいのですが); で after a negative is the request ないで (行かないで); に after
 * だろう or a volitional is "if only" (教えてくれるだろうに).
 */
function particleEnds(text: string, before: Piece | undefined): boolean {
  if (text === 'が') return isPredicate(before) || (before?.kind === 'grammar' && (before.grammar.kind === 'copula' || before.grammar.kind === 'ending'));
  if (text === 'で') return lastStep(before) === 'Negative';
  if (text === 'に') return (before?.kind === 'grammar' && before.grammar.text === 'だろう') || lastStep(before) === "Let's / I'll";
  return false;
}

/**
 * Whether a line is clearly unfinished: its last piece is a て-form, a ます-stem, たり, a condition step, a case or
 * linking particle, or 、. Never after 。！？ (or any other mark), a final particle, a word in its plain form or a
 * lengthened ending. A bare て-form request (待って) still reads as unfinished: its form is the same.
 */
export function continuesAfter(pieces: readonly Piece[]): boolean {
  let last = pieces.length - 1;
  while (last >= 0 && isSpace(pieces[last])) last -= 1;
  if (last < 0) return false;
  const piece = pieces[last];
  switch (piece.kind) {
    case 'punctuation':
      return COMMA.test(piece.text);
    case 'word': {
      // A lengthened or cut-off ending (助けてー, 待ってっ) is said as a whole: a request, not half a sentence.
      if (EMPHASIS_END.test(piece.text)) return false;
      const { steps } = piece.match;
      return steps.length > 0 && OPEN_STEPS.has(steps[steps.length - 1]);
    }
    case 'grammar':
      if (piece.grammar.kind === 'particle') return OPEN_PARTICLES.has(piece.grammar.text) && !particleEnds(piece.grammar.text, pieces[last - 1]);
      if (piece.grammar.kind === 'conjunction') return OPEN_CONJUNCTIONS.has(piece.grammar.text);
      return piece.grammar.kind === 'copula' && piece.grammar.text === 'なら';
    default:
      return false;
  }
}

/** A line as the panels hold it: its breakdown, or null while it is not broken down yet. */
export type BrokenLine = { readonly pieces: readonly Piece[] } | null | undefined;

/** A line's times, as a subtitle `Cue` and a `LyricLine` both have them (ms). */
export interface LineTiming {
  readonly startMs: number;
  readonly endMs: number;
}

/** At most this many lines make one sentence. */
export const MAX_JOINED_LINES = 3;
/** Lines further apart than this (the end of one to the start of the next) are not one sentence. */
export const MAX_GAP_MS = 2000;

/** The lines that make one sentence: `start` to `end` (exclusive), around the asked line. */
export interface SentenceRange {
  start: number;
  end: number;
}

/**
 * The lines around `index` that make one sentence, at most MAX_JOINED_LINES: an earlier line is taken while it
 * continues, then a later one while the line before it does, and only while the gap between the cues is at most
 * MAX_GAP_MS. A line not broken down yet stops the range. `{ start: index, end: index + 1 }` is the line alone.
 */
export function sentenceRange(lines: readonly BrokenLine[], cues: readonly LineTiming[], index: number): SentenceRange {
  const count = Math.min(lines.length, cues.length);
  if (index < 0 || index >= count) return { start: index, end: index + 1 };
  const joins = (before: number) => {
    const line = lines[before];
    return !!line && !!lines[before + 1] && continuesAfter(line.pieces) && cues[before + 1].startMs - cues[before].endMs <= MAX_GAP_MS;
  };
  let start = index;
  let end = index + 1;
  while (start > 0 && end - start < MAX_JOINED_LINES && joins(start - 1)) start -= 1;
  while (end < count && end - start < MAX_JOINED_LINES && joins(end - 1)) end += 1;
  return { start, end };
}

/**
 * The joined text to break down: lines run on after 、 (the comma already marks the cut), else with a full-width space
 * between them, which the breakdown treats as punctuation, so no word is made across the line break.
 */
export function joinLines(texts: readonly string[]): string {
  return texts
    .map((t) => t.trim())
    .filter(Boolean)
    .reduce((joined, text) => (!joined ? text : /[、，,]$/.test(joined) ? joined + text : `${joined}　${text}`), '');
}
