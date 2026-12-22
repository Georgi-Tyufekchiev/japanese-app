import { findLine, rng, wrapUnits, type GapStatus, type Judgement, type Seed } from './gapGame';
import { hasJapanese } from './songLines';
import type { FeedLine, FeedSong, SongPiece } from './reelsFeed';

/**
 * The line tasks of the gap game's Mix (docs/songs.md 12.5): instead of a gap, a whole line. 'order': its pieces lie shuffled
 * and are tapped back in the order they are sung. 'sense': the line's English among three. Pure and seeded, as `gapGame.ts`.
 */
export type TaskKind = 'order' | 'sense';

export interface LineTask {
  kind: TaskKind;
  /** order: the line's chunks, each the piece indexes it holds, as they are sung. */
  chunks: number[][];
  /** order: which chunk lies on each tile. */
  tiles: number[];
  /** order: the tiles already placed. */
  used: number[];
  /** sense: the lines in English to pick from, and which one it is. */
  options: string[];
  correct: number;
  picked: number | null;
  mistakes: number;
  status: GapStatus;
  judgement: Judgement | null;
}

const MIN_CHUNKS = 3;
const MAX_CHUNKS = 6;
/** A longer line does not fit over its tiles. */
const MAX_LETTERS = 24;
export const SENSE_OPTIONS = 3;
/** This many wrong tiles and the line is shown. */
export const ORDER_MISTAKES = 3;
/** Of every this many lines with a gap in Mix, one is a line task. */
const TASK_EVERY = 3;

const letters = (text: string): number => Array.from(text).length;
const chunkText = (pieces: readonly SongPiece[], chunk: readonly number[]): string => chunk.map((p) => pieces[p].surface).join('').trim();

function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The line cut into 3 to 6 chunks (a word with its particle; the shortest neighbours join when there are more); null: too short, too long or partly English. */
export function orderChunks(line: FeedLine): number[][] | null {
  const pieces = line.pieces ?? [];
  if (letters(line.text) > MAX_LETTERS || /\p{Script=Latin}/u.test(line.text)) return null;
  const chunks = wrapUnits(pieces)
    .map((unit) => unit.filter((p) => pieces[p].surface.trim() !== ''))
    .filter((unit) => unit.length > 0);
  if (chunks.some((c) => !hasJapanese(chunkText(pieces, c)))) return null;
  const size = (n: number): number => letters(chunkText(pieces, chunks[n]));
  while (chunks.length > MAX_CHUNKS) {
    let at = 0;
    for (let n = 1; n + 1 < chunks.length; n++) if (size(n) + size(n + 1) < size(at) + size(at + 1)) at = n;
    chunks.splice(at, 2, [...chunks[at], ...chunks[at + 1]]);
  }
  if (new Set(chunks.map((c) => chunkText(pieces, c))).size < MIN_CHUNKS) return null;
  return chunks;
}

function orderTask(line: FeedLine, seed: Seed): Partial<LineTask> | null {
  const chunks = orderChunks(line);
  if (!chunks) return null;
  const sung = chunks.map((_, n) => n);
  const tiles = shuffled(sung, rng(`o:${seed}`));
  // never laid out as the answer
  if (tiles.every((t, n) => t === n)) tiles.push(tiles.shift() as number);
  return { chunks, tiles };
}

const plainEnglish = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The line's English and two other lines' of about the same length; null: no English of its own, or too few others. */
function senseTask(song: FeedSong, line: FeedLine, english: Readonly<Record<number, string>>, seed: Seed): Partial<LineTask> | null {
  const own = english[line.i]?.trim();
  if (!own || own.split(/\s+/).length < 2) return null;
  // One English line for two of the song's says too much for either.
  if (english[line.i - 1]?.trim() === own || english[line.i + 1]?.trim() === own) return null;
  const rand = rng(`s:${seed}`);
  const seen = new Set([plainEnglish(own)]);
  const others: string[] = [];
  for (const l of shuffled(song.lines, rand)) {
    const text = english[l.i]?.trim();
    // A chorus sung again has the same meaning, however the page words it.
    if (!l.jp || !text || text.split(/\s+/).length < 2 || (l.firstIndex === line.firstIndex) || seen.has(plainEnglish(text))) continue;
    seen.add(plainEnglish(text));
    others.push(text);
  }
  if (others.length < SENSE_OPTIONS - 1) return null;
  others.sort((a, b) => Math.abs(a.length - own.length) - Math.abs(b.length - own.length));
  const options = shuffled([own, ...others.slice(0, SENSE_OPTIONS - 1)], rand);
  return { options, correct: options.indexOf(own) };
}

/** Line `li` as a task of `kind`; null when the line does not lend itself to it. */
export function lineTask(song: FeedSong, li: number, kind: TaskKind, english: Readonly<Record<number, string>> | null, seed: Seed): LineTask | null {
  const line = findLine(song, li);
  if (!line) return null;
  const made = kind === 'order' ? orderTask(line, `${seed}:${li}`) : english ? senseTask(song, line, english, `${seed}:${li}`) : null;
  if (!made) return null;
  return { kind, chunks: [], tiles: [], used: [], options: [], correct: -1, picked: null, mistakes: 0, status: null, judgement: null, ...made };
}

/** Which of the lines with a gap ask for the whole line in Mix: one in three, the two kinds in turn where the line allows it. The first line is always a gap. */
export function mixTasks(song: FeedSong, order: readonly number[], english: Readonly<Record<number, string>> | null, seed: Seed): Record<number, LineTask> {
  const out: Record<number, LineTask> = {};
  let next: TaskKind = 'order';
  let since = 0;
  for (const li of order) {
    since += 1;
    if (since < TASK_EVERY) continue;
    const other: TaskKind = next === 'order' ? 'sense' : 'order';
    const task: LineTask | null = lineTask(song, li, next, english, seed) ?? lineTask(song, li, other, english, seed);
    if (!task) continue;
    out[li] = task;
    next = task.kind === 'order' ? 'sense' : 'order';
    since = 0;
  }
  return out;
}

/** Whether tile `n` is the chunk that is sung next (two chunks that read the same stand for each other). */
export function tileFits(line: FeedLine, task: LineTask, n: number): boolean {
  const want = task.chunks[task.used.length];
  const got = task.chunks[task.tiles[n]];
  return !!want && !!got && chunkText(line.pieces, want) === chunkText(line.pieces, got);
}

/** What an answered line is worth: nothing wrong is Perfect; `null` is a miss. */
export function taskJudgement(task: LineTask): Judgement | null {
  if (task.kind === 'sense') return task.mistakes === 0 ? 'perfect' : null;
  return task.mistakes === 0 ? 'perfect' : task.mistakes === 1 ? 'great' : task.mistakes < ORDER_MISTAKES ? 'good' : null;
}
