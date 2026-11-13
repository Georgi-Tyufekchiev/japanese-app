import type { DailyLevel } from '@/types/daily';
import type { SentencePhrase } from '@/utils/parse/dependency';
import { pieceKey, type Piece } from '@/utils/sentence';
import { sentenceStructure } from '@/utils/sentenceCard';

import { dayNumber, rotationIndex } from './rotation';
import { createRandom, dailySeed, hashString } from './seed';

/**
 * 並べ替え Narabekae (docs/daily-games.md 3.6): a sentence with four blanks in a row, one marked ★, and four chunks to
 * put in order, as in the JLPT. Pure: the chunks come from the sentence card's phrases (`sentenceStructure`), and an
 * order counts only when the corpus' word pairs (`word_bigrams` PMI at the joins) make the original order the clear
 * best, so a second order that reads as well never makes the learner wrong. Finding five such sentences takes
 * thousands of breakdowns, so the sentences that pass are made ahead into a pool file per level
 * (`npm run daily:narabekae`, like the crossword's grids) and a day is picked from it (`narabekaeForDay`).
 */

export const NARABEKAE_SENTENCES = 5;
export const NARABEKAE_CHUNKS = 4;
/** A chunk longer than this is a clause, not a chunk (JLPT chunks are a word or two). */
export const MAX_CHUNK_LENGTH = 9;
/** A one-character chunk is a piece of a word (来 / さえ, 気 / 長に), not a chunk. */
export const MIN_CHUNK_LENGTH = 2;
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
  /**
   * The parser's phrases (`SentenceBreakdown.phrases`, only with morph.db): when given, a chunk is one of them (a
   * bunsetsu: 読んでいる, 行きますか) rather than one of the card's finer phrases.
   */
  phrases?: readonly SentencePhrase[];
}

/** Where each chunk may start, and whether it is a sentence ending on its own (か, よ: it can only go last). */
function chunkStarts(pieces: readonly Piece[], parse: readonly SentencePhrase[] | undefined): { first: number; ending: boolean }[] {
  const out: { first: number; ending: boolean; unit?: number }[] = [];
  for (const p of sentenceStructure(pieces, parse)) {
    const last = out[out.length - 1];
    if (parse && last && p.unit !== undefined && p.unit === last.unit) last.ending &&= p.role === 'ending';
    else out.push({ first: p.first, ending: p.role === 'ending', unit: p.unit });
  }
  return out;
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

const firstPos = (piece: Piece) => (piece.kind === 'word' ? (piece.match.word.senses[0]?.pos[0] ?? '') : '');

/**
 * Whether a blank's edge at piece `at` would cut what reads as one word: after a prefix (お / 電話), before a suffix or
 * counter (何 / 匹), or between a bare noun or ます-stem and the word after it (気 / 長に, 人 / ごと, 掛け / 合う:
 * compounds the breakdown split).
 */
function splitsAWord(pieces: readonly Piece[], at: number): boolean {
  if (at <= 0 || at >= pieces.length) return false;
  const prev = pieces[at - 1];
  const next = pieces[at];
  if (firstPos(prev) === 'pref' || ['suf', 'ctr', 'n-suf'].includes(firstPos(next))) return true;
  if (prev.kind !== 'word' || next.kind !== 'word') return false;
  // A bare noun (not one of time or an adverb: 毎朝 / 公園で is fine), or a ます-stem before another verb (掛け / 合う,
  // 戦い / 続ける: one compound verb).
  const pos = prev.match.word.senses[0]?.pos ?? [];
  const bareNoun = pos.includes('n') && !pos.some((p) => ['adv', 'n-t', 'n-adv', 'pn'].includes(p));
  return bareNoun || prev.match.steps.includes('ます-stem');
}

/**
 * Every run of four phrases in a row that can be blanked: no punctuation inside, each chunk short, no word cut at a
 * blank's edge, enough sentence around them, and (with a pattern) the pattern inside the four. Nearest the pattern's
 * middle first.
 */
export function chunkWindows(source: Pick<NarabekaeSource, 'pieces' | 'highlight' | 'phrases'>): Window[] {
  const fromCard = windowsOf(source.pieces, source.highlight, chunkStarts(source.pieces, undefined));
  if (!source.phrases) return fromCard;
  // The parser's phrases first (whole bunsetsu read more like the exam's chunks), then the card's where they differ,
  // so a sentence the parse cuts too coarsely for four chunks still has its windows (docs/daily-games.md 3.6).
  const fromParse = windowsOf(source.pieces, source.highlight, chunkStarts(source.pieces, source.phrases));
  const seen = new Set(fromParse.map((w) => JSON.stringify(w.ranges)));
  return [...fromParse, ...fromCard.filter((w) => !seen.has(JSON.stringify(w.ranges)))];
}

function windowsOf(pieces: readonly Piece[], highlight: readonly number[], phrases: { first: number; ending: boolean }[]): Window[] {
  const starts = phrases.map((p) => p.first);
  const bounds = starts.map((first, i) => [first, i + 1 < starts.length ? starts[i + 1] : pieces.length] as [number, number]);
  const middle = highlight.length > 0 ? (Math.min(...highlight) + Math.max(...highlight)) / 2 : pieces.length / 2;
  const windows: (Window & { distance: number })[] = [];
  for (let i = 0; i + NARABEKAE_CHUNKS <= bounds.length; i += 1) {
    // A sentence ending (か, よ) on its own is no chunk: it can only go last.
    if (phrases.slice(i, i + NARABEKAE_CHUNKS).some((p) => p.ending)) continue;
    // Punctuation at a chunk's end belongs to the sentence, not the chunk: trim it, and stop at any inside.
    const ranges = bounds.slice(i, i + NARABEKAE_CHUNKS).map(([from, to]) => {
      let end = to;
      while (end > from && pieces[end - 1].kind === 'punctuation') end -= 1;
      return [from, end] as [number, number];
    });
    const broken = ranges.some(([from, to], k) => to === from || pieces.slice(from, to).some((p) => p.kind === 'punctuation') || (k < 3 && to !== ranges[k + 1][0]));
    if (broken) continue;
    const chunks = ranges.map(([from, to]) => textOf(pieces, from, to));
    if (chunks.some((c) => [...c].length > MAX_CHUNK_LENGTH || [...c].length < MIN_CHUNK_LENGTH)) continue;
    const first = ranges[0][0];
    const last = ranges[NARABEKAE_CHUNKS - 1][1];
    if ([first, ...ranges.map(([, to]) => to)].some((at) => splitsAWord(pieces, at))) continue;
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

/**
 * A sentence that passed, as the pool file keeps it (`npm run daily:narabekae`): the chunks in the sentence's order,
 * the sentence around them, and the pattern it was chosen for. Everything a day needs, so the reader never breaks
 * down thousands of sentences to find five.
 */
export interface NarabekaeEntry {
  sentenceId: number;
  patternId: string | null;
  text: string;
  english: string | null;
  before: string;
  chunks: string[];
  after: string;
}

/** The first run of four chunks that passes, as a pool entry, or null when none does. */
export function narabekaeEntry(source: NarabekaeSource, pairScore: PairScore): NarabekaeEntry | null {
  const window = chunkWindows(source).find((w) => windowProblem(source.pieces, w, pairScore) === null);
  if (!window) return null;
  return {
    sentenceId: source.sentenceId,
    patternId: source.patternId,
    text: source.text,
    english: source.english,
    before: textOf(source.pieces, 0, window.ranges[0][0]),
    chunks: window.chunks,
    after: textOf(source.pieces, window.ranges[NARABEKAE_CHUNKS - 1][1], source.pieces.length),
  };
}

/** An entry as a puzzle item: `seed` places the ★ and shuffles the chunks, never into the right order. */
export function narabekaeItem(entry: NarabekaeEntry, seed: number): NarabekaeItem {
  const random = createRandom(seed);
  let shown = random.shuffle([0, 1, 2, 3]);
  if (shown.every((c, i) => c === i)) shown = [shown[1], shown[0], shown[2], shown[3]];
  return {
    sentenceId: entry.sentenceId,
    text: entry.text,
    english: entry.english,
    patternId: entry.patternId,
    before: entry.before,
    after: entry.after,
    chunks: shown.map((c) => entry.chunks[c]),
    answer: [0, 1, 2, 3].map((c) => shown.indexOf(c)),
    star: random.int(NARABEKAE_CHUNKS),
  };
}

export const NARABEKAE_FILE_FORMAT = 1;

/** `narabekae/N<level>.json`: the level's pool, made by `npm run daily:narabekae` and shipped with the reader. */
export interface NarabekaeLevelFile {
  format: number;
  level: DailyLevel;
  /** dict-version.json's version the pool was made from. */
  dictVersion: string;
  /** The UniDic version the sentences were broken down with (chunks from the parser's phrases); absent without it. */
  analysis?: string;
  /**
   * By pattern id, then by sentence length; sentences without a pattern (all of N2–N1, and N3's extra ones) by length
   * after them. Each sentence once.
   */
  entries: NarabekaeEntry[];
}

/** The group of the sentences without a pattern in a level that has patterns (N3, which has few: 3.6). */
const FREE = '';

/** The entries by pattern id (FREE for none), in file order. */
function byPattern(file: NarabekaeLevelFile): Map<string, NarabekaeEntry[]> {
  const groups = new Map<string, NarabekaeEntry[]>();
  for (const e of file.entries) {
    const key = e.patternId ?? FREE;
    const list = groups.get(key);
    if (list) list.push(e);
    else groups.set(key, [e]);
  }
  return groups;
}

const patterned = (file: NarabekaeLevelFile) => file.entries.some((e) => e.patternId !== null);

/** Problems with a pool file; empty when every day can be made from it. */
export function checkNarabekaeFile(file: NarabekaeLevelFile): string[] {
  const problems: string[] = [];
  if (file.format !== NARABEKAE_FILE_FORMAT) problems.push(`format ${file.format}`);
  if (!Array.isArray(file.entries)) return [...problems, 'no entries'];
  if (new Set(file.entries.map((e) => e.sentenceId)).size !== file.entries.length) problems.push('a sentence twice');
  for (const e of file.entries) {
    if (e.chunks.length !== NARABEKAE_CHUNKS || e.before + e.chunks.join('') + e.after !== e.text) problems.push(`${e.text}: the chunks don't make it`);
  }
  const free = file.entries.filter((e) => e.patternId === null).length;
  const patterns = [...byPattern(file).keys()].filter((k) => k !== FREE).length;
  if (patterns > 0 && patterns < NARABEKAE_SENTENCES && free === 0) problems.push(`only ${patterns} patterns`);
  if (free > 0 && free < NARABEKAE_SENTENCES) problems.push(`only ${free} sentences without a pattern`);
  return problems;
}

/** Turns a pattern gets per cycle at most: one per sentence it has, so a pattern with one sentence rarely repeats it. */
export const NARABEKAE_TURNS = 4;

interface Cycle {
  /** The patterns in turn, whole days (five slots each) with no pattern twice in a day. */
  slots: string[];
  /** For each slot, how many turns its pattern had before it in the cycle. */
  turn: number[];
  /** Turns per cycle by pattern. */
  turns: Map<string, number>;
}

const cycles = new WeakMap<NarabekaeLevelFile, Cycle>();

/**
 * The level's cycle of patterns: round r holds every pattern with more than r sentences (up to NARABEKAE_TURNS
 * rounds), each round in a fixed shuffled order; with sentences without a pattern (N3), one of them after every
 * pattern's turn; then laid out day by day so a day never has a pattern twice, padded to whole days.
 */
function cycleOf(file: NarabekaeLevelFile, groups: Map<string, NarabekaeEntry[]>): Cycle {
  const cached = cycles.get(file);
  if (cached) return cached;
  const patterns = [...groups.keys()].filter((k) => k !== FREE).sort();
  const random = createRandom(hashString(`narabekae|${file.level}`));
  let order: string[] = [];
  for (let round = 0; round < NARABEKAE_TURNS; round += 1) order.push(...random.shuffle(patterns.filter((p) => groups.get(p)!.length > round)));
  if (groups.has(FREE)) order = order.flatMap((p) => [p, FREE]);
  // Day by day (five slots, the cycle starts on a day): the next turn whose pattern isn't in the day yet; when none
  // is left, a turn more for the pattern with the most sentences that isn't.
  const richest = [...patterns].sort((a, b) => groups.get(b)!.length - groups.get(a)!.length || (a < b ? -1 : 1));
  const slots: string[] = [];
  const today = () => slots.slice(slots.length - (slots.length % NARABEKAE_SENTENCES));
  const fits = (p: string) => p === FREE || !today().includes(p);
  while (order.length > 0 || slots.length % NARABEKAE_SENTENCES !== 0) {
    const next = order.findIndex(fits);
    if (next >= 0) slots.push(order.splice(next, 1)[0]);
    else slots.push(richest.find(fits) ?? (groups.has(FREE) ? FREE : richest[0]));
  }
  const turns = new Map<string, number>();
  const turn = slots.map((p) => {
    const n = turns.get(p) ?? 0;
    turns.set(p, n + 1);
    return n;
  });
  const cycle = { slots, turn, turns };
  cycles.set(file, cycle);
  return cycle;
}

/**
 * The day's puzzle from the level's pool. With patterns (N5–N3): five patterns a day from the level's cycle, where a
 * pattern gets a turn for each sentence it has (up to NARABEKAE_TURNS), and every turn brings its next sentence (at
 * N3 every other slot is a sentence without a pattern). Without (N2–N1): five sentences a day in a fixed shuffled
 * order of the whole pool.
 */
export function narabekaeForDay(file: NarabekaeLevelFile, day: string): NarabekaePuzzle {
  const { level } = file;
  const key = `narabekae|${level}`;
  const first = dayNumber(day) * NARABEKAE_SENTENCES;
  const entries: NarabekaeEntry[] = [];
  if (patterned(file)) {
    const groups = byPattern(file);
    const { slots, turn, turns } = cycleOf(file, groups);
    const round = Math.floor(first / slots.length);
    const at = ((first % slots.length) + slots.length) % slots.length;
    for (let k = 0; k < NARABEKAE_SENTENCES; k += 1) {
      const id = slots[at + k];
      const list = groups.get(id)!;
      // The pattern's turns so far (earlier cycles, then this one) pick its sentence; each list starts somewhere of its own.
      const seen = round * turns.get(id)! + turn[at + k];
      entries.push(list[(((seen + hashString(id)) % list.length) + list.length) % list.length]);
    }
  } else {
    for (let k = 0; k < NARABEKAE_SENTENCES; k += 1) entries.push(file.entries[rotationIndex(file.entries.length, first + k, key)]);
  }
  return { day, level, items: entries.map((e, slot) => narabekaeItem(e, dailySeed(day, 'narabekae', level, 0, slot))) };
}

/** Problems with a day's puzzle; empty when it is fair. */
export function checkNarabekae(puzzle: NarabekaePuzzle): string[] {
  const problems: string[] = [];
  if (puzzle.items.length !== NARABEKAE_SENTENCES) problems.push(`${puzzle.items.length} sentences`);
  if (new Set(puzzle.items.map((i) => i.sentenceId)).size !== puzzle.items.length) problems.push('a sentence twice');
  const patterns = puzzle.items.map((i) => i.patternId).filter((p) => p !== null);
  if (new Set(patterns).size !== patterns.length) problems.push('a pattern twice');
  for (const item of puzzle.items) {
    const solved = item.before + item.answer.map((c) => item.chunks[c]).join('') + item.after;
    if (solved !== item.text) problems.push(`${item.text}: the answer reads ${solved}`);
    if ([...item.answer].sort().join() !== '0,1,2,3') problems.push(`${item.text}: the answer is not an order of the four`);
    if (item.answer.every((c, i) => c === i)) problems.push(`${item.text}: shown in order`);
    if (item.star < 0 || item.star >= NARABEKAE_CHUNKS) problems.push(`${item.text}: ★ at ${item.star}`);
  }
  return problems;
}
