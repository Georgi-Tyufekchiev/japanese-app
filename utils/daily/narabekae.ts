import type { DailyLevel } from '@/types/daily';
import { pieceKey, type Piece } from '@/utils/sentence';
import { sentenceStructure } from '@/utils/sentenceCard';

import { createRandom, dailySeed } from './seed';

/**
 * 並べ替え Narabekae (docs/daily-games.md 3.6): a sentence with four blanks in a row, one marked ★, and four chunks to
 * put in order, as in the JLPT. Pure: the chunks come from the sentence card's phrases (`sentenceStructure`), and an
 * order counts only when the corpus' word pairs (`word_bigrams` PMI at the joins) make the original order the clear
 * best, so a second order that reads as well never makes the learner wrong.
 */

export const NARABEKAE_SENTENCES = 5;
export const NARABEKAE_CHUNKS = 4;
/** A chunk longer than this is a clause, not a chunk (JLPT chunks are a word or two). */
export const MAX_CHUNK_LENGTH = 9;
/** Characters of the sentence outside the blanks (punctuation aside), so the blanks have something to hang on. */
export const MIN_CONTEXT = 3;
/** How much better (summed PMI at the joins) the original order must score than any other. */
export const ORDER_MARGIN = 1;

/** A corpus sentence, broken down, with the pattern it was chosen for (null at N2–N1). */
export interface NarabekaeSource {
  sentenceId: number;
  text: string;
  english: string | null;
  pieces: readonly Piece[];
  patternId: string | null;
  /** Indexes into `pieces` of the pattern (empty at N2–N1). */
  highlight: readonly number[];
}

export interface NarabekaeItem {
  sentenceId: number;
  text: string;
  english: string | null;
  patternId: string | null;
  /** The sentence before and after the blanks. */
  before: string;
  after: string;
  /** The chunks in the order shown. */
  chunks: string[];
  /** `chunks` indexes in the sentence's order. */
  answer: number[];
  /** Which blank (0–3) has the ★. */
  star: number;
}

export interface NarabekaePuzzle {
  day: string;
  level: DailyLevel;
  items: NarabekaeItem[];
}

/** PMI of a corpus pair (`word_bigrams`); 0 for a pair never seen above chance. */
export type PairScore = (prev: string, next: string) => number;

interface Window {
  /** Piece index ranges [from, to) of the four chunks. */
  ranges: [number, number][];
  chunks: string[];
}

const textOf = (pieces: readonly Piece[], from: number, to: number) =>
  pieces
    .slice(from, to)
    .map((p) => p.text)
    .join('');

const contextLength = (text: string) => [...text].filter((ch) => !/[\s\p{P}\p{S}]/u.test(ch)).length;

/**
 * Every run of four phrases in a row that can be blanked: no punctuation inside, each chunk short, enough sentence
 * around them, and (with a pattern) the pattern inside the four. Nearest the pattern's middle first.
 */
export function chunkWindows(source: Pick<NarabekaeSource, 'pieces' | 'highlight'>): Window[] {
  const { pieces, highlight } = source;
  const starts = sentenceStructure(pieces).map((p) => p.first);
  const bounds = starts.map((first, i) => [first, i + 1 < starts.length ? starts[i + 1] : pieces.length] as [number, number]);
  const middle = highlight.length > 0 ? (Math.min(...highlight) + Math.max(...highlight)) / 2 : pieces.length / 2;
  const windows: (Window & { distance: number })[] = [];
  for (let i = 0; i + NARABEKAE_CHUNKS <= bounds.length; i += 1) {
    // Punctuation at a chunk's end belongs to the sentence, not the chunk: trim it, and stop at any inside.
    const ranges = bounds.slice(i, i + NARABEKAE_CHUNKS).map(([from, to]) => {
      let end = to;
      while (end > from && pieces[end - 1].kind === 'punctuation') end -= 1;
      return [from, end] as [number, number];
    });
    const broken = ranges.some(([from, to], k) => to === from || pieces.slice(from, to).some((p) => p.kind === 'punctuation') || (k < 3 && to !== ranges[k + 1][0]));
    if (broken) continue;
    const chunks = ranges.map(([from, to]) => textOf(pieces, from, to));
    if (chunks.some((c) => [...c].length > MAX_CHUNK_LENGTH)) continue;
    const first = ranges[0][0];
    const last = ranges[NARABEKAE_CHUNKS - 1][1];
    if (highlight.some((h) => h < first || h >= last)) continue;
    if (contextLength(textOf(pieces, 0, first)) + contextLength(textOf(pieces, last, pieces.length)) < MIN_CONTEXT) continue;
    windows.push({ ranges, chunks, distance: Math.abs((first + last - 1) / 2 - middle) });
  }
  return windows.sort((a, b) => a.distance - b.distance || a.ranges[0][0] - b.ranges[0][0]).map(({ ranges, chunks }) => ({ ranges, chunks }));
}

/** Every order of 0..n-1. */
export function permutations(n: number): number[][] {
  if (n <= 1) return [[...Array(n).keys()]];
  return permutations(n - 1).flatMap((rest) => Array.from({ length: n }, (_, at) => [...rest.slice(0, at), n - 1, ...rest.slice(at)]));
}

/** The last grammar piece of a chunk (its particle), if it ends in one. */
const endingParticle = (pieces: readonly Piece[], [from, to]: [number, number]) => {
  const last = pieces[to - 1];
  return to > from && last.kind === 'grammar' ? last.text : null;
};

/**
 * Why a window can't be a puzzle, or null when it can: two chunks the same, two ending in the same particle (they
 * could swap), or another order whose joins score within ORDER_MARGIN of the original's.
 */
export function windowProblem(pieces: readonly Piece[], window: Window, pairScore: PairScore): string | null {
  if (new Set(window.chunks).size < window.chunks.length) return 'two chunks the same';
  const endings = window.ranges.map((r) => endingParticle(pieces, r)).filter((e): e is string => e !== null);
  if (new Set(endings).size < endings.length) return 'two chunks end in the same particle';

  const key = (i: number) => (i >= 0 && i < pieces.length ? pieceKey(pieces[i]) : null);
  const join = (prev: string | null, next: string | null) => (prev && next ? pairScore(prev, next) : 0);
  const before = key(window.ranges[0][0] - 1);
  const after = key(window.ranges[NARABEKAE_CHUNKS - 1][1]);
  const score = (order: readonly number[]) => {
    let total = join(before, key(window.ranges[order[0]][0]));
    for (let k = 0; k + 1 < order.length; k += 1) total += join(key(window.ranges[order[k]][1] - 1), key(window.ranges[order[k + 1]][0]));
    return total + join(key(window.ranges[order[order.length - 1]][1] - 1), after);
  };
  const original = score([0, 1, 2, 3]);
  for (const order of permutations(NARABEKAE_CHUNKS)) {
    if (order.every((c, i) => c === i)) continue;
    if (original - score(order) < ORDER_MARGIN) return `${order.map((c) => window.chunks[c]).join(' ')} reads as well`;
  }
  return null;
}

/** The sentence as a puzzle, or null when no run of four chunks passes. `seed` places the ★ and shuffles the chunks. */
export function makeNarabekaeItem(source: NarabekaeSource, pairScore: PairScore, seed: number): NarabekaeItem | null {
  const window = chunkWindows(source).find((w) => windowProblem(source.pieces, w, pairScore) === null);
  if (!window) return null;
  const random = createRandom(seed);
  let shown = random.shuffle([0, 1, 2, 3]);
  // Never shown in the right order.
  if (shown.every((c, i) => c === i)) shown = [shown[1], shown[0], shown[2], shown[3]];
  return {
    sentenceId: source.sentenceId,
    text: source.text,
    english: source.english,
    patternId: source.patternId,
    before: textOf(source.pieces, 0, window.ranges[0][0]),
    after: textOf(source.pieces, window.ranges[NARABEKAE_CHUNKS - 1][1], source.pieces.length),
    chunks: shown.map((c) => window.chunks[c]),
    answer: [0, 1, 2, 3].map((c) => shown.indexOf(c)),
    star: random.int(NARABEKAE_CHUNKS),
  };
}

/**
 * The day's puzzle from candidate sentences in the order they should be tried (the pool rotates patterns and
 * sentences by day): the first NARABEKAE_SENTENCES that make a puzzle, one per pattern.
 */
export function generateNarabekae(
  day: string,
  level: DailyLevel,
  candidates: Iterable<NarabekaeSource>,
  /** The corpus' pair scores for a sentence (the pool loads those among its pieces). */
  pairScore: (source: NarabekaeSource) => PairScore,
): NarabekaePuzzle {
  const items: NarabekaeItem[] = [];
  const patterns = new Set<string>();
  for (const source of candidates) {
    if (items.length === NARABEKAE_SENTENCES) break;
    if (source.patternId !== null && patterns.has(source.patternId)) continue;
    const item = makeNarabekaeItem(source, pairScore(source), dailySeed(day, 'narabekae', level, items.length, source.sentenceId));
    if (!item) continue;
    if (source.patternId !== null) patterns.add(source.patternId);
    items.push(item);
  }
  return { day, level, items };
}

/** Problems with a day's puzzle; empty when it is fair. */
export function checkNarabekae(puzzle: NarabekaePuzzle): string[] {
  const problems: string[] = [];
  if (puzzle.items.length !== NARABEKAE_SENTENCES) problems.push(`${puzzle.items.length} sentences`);
  if (new Set(puzzle.items.map((i) => i.sentenceId)).size !== puzzle.items.length) problems.push('a sentence twice');
  for (const item of puzzle.items) {
    const solved = item.before + item.answer.map((c) => item.chunks[c]).join('') + item.after;
    if (solved !== item.text) problems.push(`${item.text}: the answer reads ${solved}`);
    if ([...item.answer].sort().join() !== '0,1,2,3') problems.push(`${item.text}: the answer is not an order of the four`);
    if (item.answer.every((c, i) => c === i)) problems.push(`${item.text}: shown in order`);
    if (item.star < 0 || item.star >= NARABEKAE_CHUNKS) problems.push(`${item.text}: ★ at ${item.star}`);
  }
  return problems;
}
