import type { DailyLevel } from '@/types/daily';

import { BLOCK, crosswordKana } from './crossword';
import { packGrid, unpackGrid, type CrosswordEntry, type CrosswordGrid, type StoredGrid } from './crosswordFile';

/**
 * Playing クロスワード (docs/daily-games.md 3.5): the cells typed so far, checks and reveals. Pure: a move is a kana (any
 * kana; small ones become full size), never a key event, so a screen decides how typing works. The saved result holds the
 * grid itself, so it shows as it was whatever the grid file says later.
 */

/** Each revealed cell takes this many points off the score. */
export const CROSSWORD_REVEAL_COST = 3;

export interface CrosswordPlay {
  day: string;
  level: DailyLevel;
  grid: CrosswordGrid;
  /** A cell each (row-major): katakana, '' when empty or a block. */
  cells: string[];
  /** Cells the game filled in (a reveal): locked, and they cost points. */
  revealed: number[];
  /** Cells a check found wrong, until they are changed. */
  wrong: number[];
  checks: number;
  /** Gave up: every cell was shown, and the game is over but not solved. */
  gaveUp: boolean;
}

export const newCrosswordPlay = (grid: CrosswordGrid, level: DailyLevel): CrosswordPlay => ({
  day: grid.day,
  level,
  grid,
  cells: Array<string>(grid.size * grid.size).fill(''),
  revealed: [],
  wrong: [],
  checks: 0,
  gaveUp: false,
});

export const isBlock = (grid: CrosswordGrid, index: number): boolean => grid.rows[Math.floor(index / grid.size)][index % grid.size] === BLOCK;
const solutionAt = (grid: CrosswordGrid, index: number): string => grid.rows[Math.floor(index / grid.size)][index % grid.size];

/** The cell indexes of an entry, in order. */
export function entryCells(grid: CrosswordGrid, entry: CrosswordEntry): number[] {
  return [...entry.answer].map((_, i) =>
    entry.direction === 'across' ? entry.row * grid.size + entry.col + i : (entry.row + i) * grid.size + entry.col,
  );
}

/** Every cell that holds a letter. */
export const letterCells = (grid: CrosswordGrid): number[] =>
  Array.from({ length: grid.size * grid.size }, (_, i) => i).filter((i) => !isBlock(grid, i));

const without = (list: readonly number[], index: number) => list.filter((i) => i !== index);

/** Types a kana into a cell: a locked (revealed) cell and a block take nothing; anything but kana is ignored. */
export function crosswordType(play: CrosswordPlay, index: number, kana: string): CrosswordPlay {
  const letter = crosswordKana(kana);
  if (letter === null || [...letter].length !== 1) return play;
  if (isBlock(play.grid, index) || play.revealed.includes(index) || play.gaveUp) return play;
  return { ...play, cells: play.cells.map((c, i) => (i === index ? letter : c)), wrong: without(play.wrong, index) };
}

export function crosswordClear(play: CrosswordPlay, index: number): CrosswordPlay {
  if (isBlock(play.grid, index) || play.revealed.includes(index) || play.gaveUp || play.cells[index] === '') return play;
  return { ...play, cells: play.cells.map((c, i) => (i === index ? '' : c)), wrong: without(play.wrong, index) };
}

/** Checks cells (a word's, or all): the filled ones that are wrong are marked until changed. Counts as one check. */
export function crosswordCheck(play: CrosswordPlay, indexes: readonly number[]): CrosswordPlay {
  const set = new Set(indexes);
  const found = indexes.filter((i) => play.cells[i] !== '' && play.cells[i] !== solutionAt(play.grid, i));
  return { ...play, wrong: [...new Set([...play.wrong.filter((i) => !set.has(i)), ...found])].sort((a, b) => a - b), checks: play.checks + 1 };
}

/** Shows one cell's answer. */
export function crosswordReveal(play: CrosswordPlay, index: number): CrosswordPlay {
  if (isBlock(play.grid, index) || play.revealed.includes(index) || play.gaveUp) return play;
  if (play.cells[index] === solutionAt(play.grid, index)) return play;
  return {
    ...play,
    cells: play.cells.map((c, i) => (i === index ? solutionAt(play.grid, index) : c)),
    revealed: [...play.revealed, index],
    wrong: without(play.wrong, index),
  };
}

/** Gives up: every cell shows its answer; the game is over, not solved. */
export function crosswordGiveUp(play: CrosswordPlay): CrosswordPlay {
  if (crosswordFinished(play)) return play;
  return { ...play, cells: play.cells.map((_, i) => (isBlock(play.grid, i) ? '' : solutionAt(play.grid, i))), wrong: [], gaveUp: true };
}

export const crosswordCorrect = (play: CrosswordPlay): number => letterCells(play.grid).filter((i) => play.cells[i] === solutionAt(play.grid, i)).length;
export const crosswordComplete = (play: CrosswordPlay): boolean => crosswordCorrect(play) === letterCells(play.grid).length;
export const crosswordFinished = (play: CrosswordPlay): boolean => play.gaveUp || crosswordComplete(play);
export const crosswordSolved = (play: CrosswordPlay): boolean => !play.gaveUp && crosswordComplete(play);

/** Cells right by the learner's own hand, less the cost of each reveal. */
export const crosswordScore = (play: CrosswordPlay): number =>
  play.gaveUp ? 0 : Math.max(0, crosswordCorrect(play) - play.revealed.length * (1 + CROSSWORD_REVEAL_COST));

/** The entries (across, then down) that a cell is in. */
export const entriesAt = (grid: CrosswordGrid, index: number): CrosswordEntry[] =>
  grid.entries.filter((e) => entryCells(grid, e).includes(index));

interface StoredCrossword {
  v: 1;
  day: string;
  level: DailyLevel;
  dict: string;
  grid: StoredGrid;
  cells: string[];
  revealed: number[];
  wrong: number[];
  checks: number;
  gaveUp: boolean;
}

export function toCrosswordResult(play: CrosswordPlay): { solved: boolean; finished: boolean; score: number; result: string } {
  const stored: StoredCrossword = {
    v: 1,
    day: play.day,
    level: play.level,
    dict: play.grid.dict,
    grid: packGrid(play.grid, play.grid.dict, play.level),
    cells: play.cells,
    revealed: play.revealed,
    wrong: play.wrong,
    checks: play.checks,
    gaveUp: play.gaveUp,
  };
  return { solved: crosswordSolved(play), finished: crosswordFinished(play), score: crosswordScore(play), result: JSON.stringify(stored) };
}

export function parseCrosswordResult(json: string): CrosswordPlay | null {
  try {
    const s = JSON.parse(json) as Partial<StoredCrossword> | null;
    if (!s || s.v !== 1 || !s.grid || !Array.isArray(s.grid.rows) || !Array.isArray(s.cells) || !s.level) return null;
    const grid = unpackGrid({ level: s.level, dictVersion: s.dict ?? '' }, s.grid);
    if (s.cells.length !== grid.size * grid.size) return null;
    return {
      day: grid.day,
      level: s.level,
      grid,
      cells: s.cells,
      revealed: s.revealed ?? [],
      wrong: s.wrong ?? [],
      checks: s.checks ?? 0,
      gaveUp: s.gaveUp === true,
    };
  } catch {
    return null;
  }
}
