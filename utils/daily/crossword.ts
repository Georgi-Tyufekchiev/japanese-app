import type { DailyLevel } from '@/types/daily';

import type { CrosswordClue, CrosswordEntry, CrosswordGrid } from './crosswordFile';
import { createRandom, dailySeed } from './seed';

/**
 * クロスワード Crossword (docs/daily-games.md 3.5): a katakana grid, one kana per cell, as Japanese crosswords are
 * written (small kana full size: ャ → ヤ, ッ → ツ; ー a cell of its own). The grids are made at build time
 * (`npm run daily:crosswords`) from fixed templates (utils/daily/crosswordTemplates.ts) and shipped as a file per
 * level (utils/daily/crosswordFile.ts); the reader only plays them. Pure.
 */

export const BLOCK = '#';
const OPEN = '.';

export type Direction = 'across' | 'down';

const SMALL_TO_FULL: Readonly<Record<string, string>> = {
  ァ: 'ア',
  ィ: 'イ',
  ゥ: 'ウ',
  ェ: 'エ',
  ォ: 'オ',
  ッ: 'ツ',
  ャ: 'ヤ',
  ュ: 'ユ',
  ョ: 'ヨ',
  ヮ: 'ワ',
  ヵ: 'カ',
  ヶ: 'ケ',
};

/** A reading as crossword cells: katakana, small kana full size; null when it has anything else (・, letters). */
export function crosswordKana(reading: string): string | null {
  const katakana = reading
    .replace(/[ぁ-ゖ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60))
    .replace(/[ァィゥェォッャュョヮヵヶ]/g, (ch) => SMALL_TO_FULL[ch]);
  return /^[ア-ヴー]+$/.test(katakana) ? katakana : null;
}

/** A run of two or more open cells: one answer. */
export interface Slot {
  direction: Direction;
  row: number;
  col: number;
  length: number;
  /** Cell indices (row * size + col), in reading order. */
  cells: number[];
}

/** The slots of a grid (blocks '#', anything else a cell), across first, each in reading order. */
export function gridSlots(rows: readonly string[]): Slot[] {
  const size = rows.length;
  const open = (r: number, c: number) => r >= 0 && c >= 0 && r < size && c < size && [...rows[r]][c] !== BLOCK;
  const slots: Slot[] = [];
  for (const direction of ['across', 'down'] as const) {
    const [dr, dc] = direction === 'across' ? [0, 1] : [1, 0];
    for (let r = 0; r < size; r += 1)
      for (let c = 0; c < size; c += 1) {
        if (!open(r, c) || open(r - dr, c - dc)) continue;
        const cells: number[] = [];
        for (let rr = r, cc = c; open(rr, cc); rr += dr, cc += dc) cells.push(rr * size + cc);
        if (cells.length >= 2) slots.push({ direction, row: r, col: c, length: cells.length, cells });
      }
  }
  return slots;
}

/**
 * Problems with a template ('#' a block, '.' a cell): square, symmetric under a half turn, no blocks side by side or in
 * the corners, every cell in a run of two or more, the cells connected, no run longer than `maxRun`.
 */
export function checkTemplate(rows: readonly string[], maxRun = rows.length): string[] {
  const problems: string[] = [];
  const size = rows.length;
  const cell = (r: number, c: number) => [...rows[r]][c];
  if (rows.some((row) => [...row].length !== size)) return ['not square'];
  if (rows.some((row) => /[^#.]/.test(row))) problems.push('only # and . are allowed');
  const isBlock = (r: number, c: number) => cell(r, c) === BLOCK;
  for (let r = 0; r < size; r += 1)
    for (let c = 0; c < size; c += 1) {
      if (isBlock(r, c) !== isBlock(size - 1 - r, size - 1 - c)) problems.push(`not symmetric at ${r},${c}`);
      if (isBlock(r, c) && ((c + 1 < size && isBlock(r, c + 1)) || (r + 1 < size && isBlock(r + 1, c))))
        problems.push(`blocks side by side at ${r},${c}`);
    }
  const last = size - 1;
  if ([isBlock(0, 0), isBlock(0, last), isBlock(last, 0), isBlock(last, last)].some(Boolean)) problems.push('a block in a corner');
  const slots = gridSlots(rows);
  const covered = new Set(slots.flatMap((s) => s.cells));
  const open: number[] = [];
  for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) if (!isBlock(r, c)) open.push(r * size + c);
  if (open.length === 0) return [...problems, 'no cells'];
  if (open.some((i) => !covered.has(i))) problems.push('a cell in no word');
  if (slots.some((s) => s.length > maxRun)) problems.push(`a word longer than ${maxRun}`);
  // Connected: a flood fill from the first open cell reaches them all.
  const seen = new Set<number>([open[0]]);
  const queue = [open[0]];
  while (queue.length > 0) {
    const i = queue.pop()!;
    const r = Math.floor(i / size);
    const c = i % size;
    for (const [nr, nc] of [
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ]) {
      if (nr < 0 || nc < 0 || nr >= size || nc >= size || isBlock(nr, nc)) continue;
      const j = nr * size + nc;
      if (!seen.has(j)) {
        seen.add(j);
        queue.push(j);
      }
    }
  }
  if (seen.size !== open.length) problems.push('the cells are not connected');
  return problems;
}

/** A word the fill may use. */
export interface FillWord {
  wordId: number;
  /** crosswordKana of its reading. */
  answer: string;
  usage: number;
  /** Added to the word's priority (words at the puzzle's level, so N1 isn't all N5 words). */
  bonus?: number;
}

export interface FillOptions {
  seed: number;
  /** Candidates tried before the fill gives up (a count, not a time, so a rebuild writes the same file). */
  maxSteps: number;
  /** How often each answer was used on recent days: each use lowers it, so the same few short words don't come back. */
  recent?: ReadonlyMap<string, number>;
  /** Answers not to use at all (those of the last few days). */
  exclude?: ReadonlySet<string>;
  /** How many candidates a slot tries before backing up. */
  branching?: number;
}

export interface FillResult<W extends FillWord> {
  /** Each slot's word, in the order of `gridSlots`. */
  words: W[];
  /** The grid's rows, blocks '#'. */
  rows: string[];
  steps: number;
}

/** Priority lost per recent use: more than the gap between the most and least used words (log usage). */
const RECENT_WEIGHT = 10;
/** A word leaving a crossing slot with fewer candidates than this is tried after the others. */
const TIGHT = 12;

const popcount = (bits: Uint32Array) => {
  let n = 0;
  for (let i = 0; i < bits.length; i += 1) {
    let v = bits[i];
    v -= (v >>> 1) & 0x55555555;
    v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
    n += (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }
  return n;
};

/**
 * Fills a template by backtracking: the slot with the fewest candidates first, common words first (with seeded noise),
 * recent answers last, no answer twice. Null when `maxSteps` run out.
 */
export function fillTemplate<W extends FillWord>(
  template: readonly string[],
  words: readonly W[],
  options: FillOptions,
): FillResult<W> | null {
  const size = template.length;
  const slots = gridSlots(template);
  const random = createRandom(options.seed);
  const branching = options.branching ?? 40;
  const recent = options.recent ?? new Map<string, number>();

  // Per length: the words in priority order, and a bitset per (position, kana).
  const lengths = [...new Set(slots.map((s) => s.length))];
  const byLength = new Map<number, { words: W[]; index: Map<string, Uint32Array>; all: Uint32Array }>();
  for (const length of lengths) {
    const seen = new Set<string>();
    const list = words
      .filter((w) => [...w.answer].length === length && !options.exclude?.has(w.answer) && !seen.has(w.answer) && seen.add(w.answer))
      .map((w) => ({
        w,
        score: Math.log1p(w.usage) + (w.bonus ?? 0) + random.next() * 2.5 - RECENT_WEIGHT * (recent.get(w.answer) ?? 0),
      }))
      .sort((a, b) => b.score - a.score || a.w.wordId - b.w.wordId)
      .map((x) => x.w);
    const n32 = Math.ceil(list.length / 32);
    const index = new Map<string, Uint32Array>();
    const all = new Uint32Array(n32);
    list.forEach((w, i) => {
      all[i >>> 5] |= 1 << (i & 31);
      [...w.answer].forEach((ch, pos) => {
        const key = `${pos}|${ch}`;
        let bits = index.get(key);
        if (!bits) index.set(key, (bits = new Uint32Array(n32)));
        bits[i >>> 5] |= 1 << (i & 31);
      });
    });
    byLength.set(length, { words: list, index, all });
  }

  const cells: (string | null)[] = template.flatMap((row) => [...row].map(() => null));
  const placed: (W | null)[] = slots.map(() => null);
  const used = new Set<string>();
  const crossing = slots.map((s) => slots.map((t, j) => (t !== s && t.cells.some((c) => s.cells.includes(c)) ? j : -1)).filter((j) => j >= 0));

  const candidates = (slot: Slot): Uint32Array => {
    const table = byLength.get(slot.length)!;
    const bits = table.all.slice();
    slot.cells.forEach((cell, pos) => {
      const ch = cells[cell];
      if (ch === null) return;
      const mask = table.index.get(`${pos}|${ch}`);
      if (!mask) bits.fill(0);
      else for (let i = 0; i < bits.length; i += 1) bits[i] &= mask[i];
    });
    return bits;
  };

  let steps = 0;
  const solve = (): boolean => {
    let best = -1;
    let bestBits: Uint32Array | null = null;
    let bestCount = Infinity;
    for (let i = 0; i < slots.length; i += 1) {
      if (placed[i]) continue;
      const bits = candidates(slots[i]);
      const count = popcount(bits);
      if (count < bestCount) {
        best = i;
        bestBits = bits;
        bestCount = count;
        if (count === 0) return false;
      }
    }
    if (best < 0) return true;
    const slot = slots[best];
    const table = byLength.get(slot.length)!;
    const before = slot.cells.map((c) => cells[c]);
    const put = (word: W | null) => {
      const chars = word ? [...word.answer] : null;
      slot.cells.forEach((c, pos) => (cells[c] = chars ? chars[pos] : before[pos]));
    };
    // The next `branching` words in priority order; those that would leave a crossing slot with only a few words
    // go last, so a verb's final ル doesn't start a down word that only 類似 or 留守 can fill, day after day.
    const choices: { word: W; tight: boolean }[] = [];
    for (let k = 0; k < table.words.length && choices.length < branching; k += 1) {
      if (!(bestBits![k >>> 5] & (1 << (k & 31)))) continue;
      const word = table.words[k];
      if (used.has(word.answer)) continue;
      put(word);
      const fewest = Math.min(
        Infinity,
        ...crossing[best].filter((j) => placed[j] === null).map((j) => popcount(candidates(slots[j]))),
      );
      put(null);
      if (fewest > 0) choices.push({ word, tight: fewest < TIGHT });
    }
    const ordered = [...choices.filter((c) => !c.tight), ...choices.filter((c) => c.tight)];
    for (const { word } of ordered) {
      steps += 1;
      if (steps > options.maxSteps) return false;
      put(word);
      placed[best] = word;
      used.add(word.answer);
      if (solve()) return true;
      used.delete(word.answer);
      placed[best] = null;
      put(null);
      if (steps > options.maxSteps) return false;
    }
    return false;
  };

  if (!solve()) return null;
  const rows = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => cells[r * size + c] ?? BLOCK).join(''),
  );
  return { words: placed as W[], rows, steps };
}

/** Clue numbers: a cell that starts an across or a down word gets the next number, in reading order. */
export function clueNumbers(rows: readonly string[]): Map<number, number> {
  const size = rows.length;
  const starts = new Set(gridSlots(rows).map((s) => s.row * size + s.col));
  const numbers = new Map<number, number>();
  let n = 0;
  for (let i = 0; i < size * size; i += 1) if (starts.has(i)) numbers.set(i, (n += 1));
  return numbers;
}

/** A word the build may put in a grid, with its clue ready. */
export interface CrosswordWord extends FillWord {
  word: string;
  reading: string;
  clue: CrosswordClue;
}

/** Steps one fill may take; the day tries templates (and seeds) until one fills. */
export const CROSSWORD_MAX_STEPS = 20000;
/** Days an answer rests before it may come back, unless no grid fills without it (`generateCrossword`'s `rested`). */
export const REST_DAYS = 10;
const CROSSWORD_ATTEMPTS = 40;

/** A filled template as a day's grid: numbered entries, across first. */
export function toCrosswordGrid(day: string, dict: string, fill: FillResult<CrosswordWord>): CrosswordGrid {
  const size = fill.rows.length;
  const slots = gridSlots(fill.rows);
  const numbers = clueNumbers(fill.rows);
  const entries: CrosswordEntry[] = slots.map((slot, i) => {
    const w = fill.words[i];
    return {
      number: numbers.get(slot.row * size + slot.col)!,
      direction: slot.direction,
      row: slot.row,
      col: slot.col,
      answer: w.answer,
      wordId: w.wordId,
      word: w.word,
      reading: w.reading,
      clue: w.clue,
    };
  });
  entries.sort((a, b) => (a.direction === b.direction ? a.number - b.number : a.direction === 'across' ? -1 : 1));
  return { day, dict, size, rows: fill.rows, entries };
}

/**
 * The day's grid from a level's words: templates in a seeded order, each tried with its own seed until one fills.
 * `recent` counts the answers of the days just before, tried last; `rested` (the last REST_DAYS' answers) are left out
 * while the first half of the attempts run. Null if every attempt runs out of steps.
 */
export function generateCrossword(
  day: string,
  level: DailyLevel,
  templates: readonly (readonly string[])[],
  words: readonly CrosswordWord[],
  dict: string,
  recent: ReadonlyMap<string, number> = new Map(),
  rested: ReadonlySet<string> = new Set(),
): CrosswordGrid | null {
  const order = createRandom(dailySeed(day, 'crossword', level)).shuffle(templates.map((_, i) => i));
  for (let attempt = 0; attempt < CROSSWORD_ATTEMPTS; attempt += 1) {
    const template = templates[order[attempt % order.length]];
    const fill = fillTemplate(template, words, {
      seed: dailySeed(day, 'crossword', level, attempt + 1),
      maxSteps: CROSSWORD_MAX_STEPS,
      recent,
      // The first half of the attempts keep the last few days' answers out; the rest only put them last.
      exclude: attempt < CROSSWORD_ATTEMPTS / 2 ? rested : undefined,
    });
    if (fill) return toCrosswordGrid(day, dict, fill);
  }
  return null;
}

/**
 * Problems with a grid; empty when every run of two or more cells is exactly one entry whose answer is its cells, no
 * answer comes twice, the numbers follow reading order and the template keeps the rules. `isWord` checks an entry
 * against the dictionary (the integration test passes the level's pool).
 */
export function checkCrossword(grid: CrosswordGrid, isWord: (entry: CrosswordEntry) => boolean = () => true): string[] {
  const problems: string[] = [];
  const template = grid.rows.map((row) => [...row].map((ch) => (ch === BLOCK ? BLOCK : OPEN)).join(''));
  problems.push(...checkTemplate(template));
  const slots = gridSlots(grid.rows);
  const numbers = clueNumbers(grid.rows);
  const key = (direction: Direction, row: number, col: number) => `${direction}:${row}:${col}`;
  const entries = new Map(grid.entries.map((e) => [key(e.direction, e.row, e.col), e]));
  if (grid.entries.length !== slots.length) problems.push(`${grid.entries.length} entries for ${slots.length} words`);
  const cells = grid.rows.flatMap((row) => [...row]);
  for (const slot of slots) {
    const entry = entries.get(key(slot.direction, slot.row, slot.col));
    const text = slot.cells.map((c) => cells[c]).join('');
    if (!entry) {
      problems.push(`no entry for ${text} (${slot.direction} ${slot.row},${slot.col})`);
      continue;
    }
    if (entry.answer !== text) problems.push(`${entry.answer} doesn't match the cells ${text}`);
    if (entry.number !== numbers.get(slot.row * grid.size + slot.col)) problems.push(`${entry.answer} numbered ${entry.number}`);
    if (crosswordKana(entry.reading) !== entry.answer) problems.push(`${entry.answer} isn't the reading ${entry.reading}`);
    if (!isWord(entry)) problems.push(`${entry.word} (${entry.answer}) is not a word of the level`);
  }
  const answers = grid.entries.map((e) => e.answer);
  if (new Set(answers).size !== answers.length) problems.push('an answer twice');
  return problems;
}
