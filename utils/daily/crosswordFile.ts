import type { DailyLevel } from '@/types/daily';

import { clueNumbers, crosswordKana, gridSlots, type Direction } from './crossword';
import { dayNumber } from './rotation';
import { hashString } from './seed';

/**
 * The crossword grid files (docs/daily-games.md 3.5): one per level, `crosswords/N<level>.json`, made at build time by
 * `npm run daily:crosswords` and shipped with the reader (`reader/public/daily/crosswords/`); the phone can get its own
 * copy later from the same script. Pure: the shapes, the day's grid and how many days are left.
 */

export const CROSSWORD_FILE_FORMAT = 1;

/** Grid size by level: 5 × 5 at N5 (its pool is too small for 7 × 7), up to 11 × 11 at N1. */
export const CROSSWORD_SIZE: Readonly<Record<DailyLevel, 5 | 7 | 9 | 11>> = { 5: 5, 4: 7, 3: 9, 2: 9, 1: 11 };

export type CrosswordClue =
  /** N5–N4: the word as written, so the grid tests its reading. */
  | { kind: 'kanji'; text: string; gloss: string }
  /** N3, a kana word at N5–N4 (written, it would be the answer), a word without a fair sentence: the meaning only. */
  | { kind: 'meaning'; gloss: string }
  /** N2–N1: a Tanaka sentence with the word blanked out as （　）. */
  | { kind: 'sentence'; text: string; gloss: string };

export interface CrosswordEntry {
  number: number;
  direction: Direction;
  row: number;
  col: number;
  /** The cells: katakana, small kana full size. */
  answer: string;
  wordId: number;
  word: string;
  reading: string;
  clue: CrosswordClue;
}

export interface CrosswordGrid {
  /** The day it was made for (YYYY-MM-DD). */
  day: string;
  /** dict-version.json's version the grid was made from. */
  dict: string;
  size: number;
  /** The solution, a row per string: katakana, '#' for a block. */
  rows: string[];
  /** Across first, then down, each by number. */
  entries: CrosswordEntry[];
}

/**
 * An entry as stored: direction ('a' across, 'd' down), row, column, word id, word, reading, gloss, and the clue when
 * it isn't the level's usual one: a sentence, or MEANING_ONLY. The usual clue is the written word at N5–N4 and the
 * meaning above. The number and the answer (the cells) are worked out when it is read.
 */
export type StoredEntry = [direction: 'a' | 'd', row: number, col: number, wordId: number, word: string, reading: string, gloss: string, clue?: string];

/** The stored clue of a kana word at N5–N4: the meaning only. Never a sentence (they all have （　）). */
export const MEANING_ONLY = 'm';

const kanjiClues = (level: DailyLevel) => level >= 4;

export interface StoredGrid {
  day: string;
  /** Only when it differs from the file's `dictVersion` (grids kept over a dictionary rebuild). */
  dict?: string;
  rows: string[];
  entries: StoredEntry[];
}

export interface CrosswordLevelFile {
  format: number;
  level: DailyLevel;
  /** The dictionary the newest grids were made from. */
  dictVersion: string;
  /** The day of `grids[0]`. */
  start: string;
  /** One a day from `start`. */
  grids: StoredGrid[];
}

/** A grid as stored in the file. */
export function packGrid(grid: CrosswordGrid, fileDict: string, level: DailyLevel): StoredGrid {
  return {
    day: grid.day,
    ...(grid.dict !== fileDict ? { dict: grid.dict } : {}),
    rows: grid.rows,
    entries: grid.entries.map((e): StoredEntry => {
      const d = e.direction === 'across' ? 'a' : 'd';
      if (e.clue.kind === 'sentence') return [d, e.row, e.col, e.wordId, e.word, e.reading, e.clue.gloss, e.clue.text];
      if (e.clue.kind === 'meaning' && kanjiClues(level))
        return [d, e.row, e.col, e.wordId, e.word, e.reading, e.clue.gloss, MEANING_ONLY];
      return [d, e.row, e.col, e.wordId, e.word, e.reading, e.clue.gloss];
    }),
  };
}

/** A stored grid as played: numbers, answers from the cells, clues by the level (the written word at N5–N4). */
export function unpackGrid(file: Pick<CrosswordLevelFile, 'level' | 'dictVersion'>, stored: StoredGrid): CrosswordGrid {
  const size = stored.rows.length;
  const numbers = clueNumbers(stored.rows);
  const slots = new Map(gridSlots(stored.rows).map((s) => [`${s.direction}:${s.row}:${s.col}`, s]));
  const cells = stored.rows.flatMap((row) => [...row]);
  const entries = stored.entries.map(([d, row, col, wordId, word, reading, gloss, kept]): CrosswordEntry => {
    const direction: Direction = d === 'a' ? 'across' : 'down';
    const slot = slots.get(`${direction}:${row}:${col}`);
    const answer = slot ? slot.cells.map((c) => cells[c]).join('') : (crosswordKana(reading) ?? '');
    const clue: CrosswordClue =
      kept === MEANING_ONLY
        ? { kind: 'meaning', gloss }
        : kept !== undefined
          ? { kind: 'sentence', text: kept, gloss }
          : kanjiClues(file.level)
            ? { kind: 'kanji', text: word, gloss }
            : { kind: 'meaning', gloss };
    return { number: numbers.get(row * size + col) ?? 0, direction, row, col, answer, wordId, word, reading, clue };
  });
  return { day: stored.day, dict: stored.dict ?? file.dictVersion, size, rows: stored.rows, entries };
}

/** Days from `day` until the file's last grid (0 on the last day, negative once past it). */
export function crosswordDaysLeft(file: CrosswordLevelFile, day: string): number {
  return file.grids.length - 1 - (dayNumber(day) - dayNumber(file.start));
}

/**
 * The grid for a day. Inside the file it is that day's; before or after it, the file cycles, each pass shifted by a
 * seeded offset so the same date a pass later doesn't repeat the same grid.
 */
export function crosswordForDay(file: CrosswordLevelFile, day: string): CrosswordGrid {
  const n = file.grids.length;
  if (n === 0) throw new Error(`No crosswords for N${file.level}`);
  const index = dayNumber(day) - dayNumber(file.start);
  if (index >= 0 && index < n) return unpackGrid(file, file.grids[index]);
  const pass = Math.floor(index / n);
  const offset = hashString(`crossword|${file.level}|${pass}`) % n;
  return unpackGrid(file, file.grids[((index % n) + n + offset) % n]);
}

/** Problems with a file's shape (a corrupt download, an old format); empty when it can be played. */
export function checkCrosswordFile(file: unknown): string[] {
  const f = file as Partial<CrosswordLevelFile> | null;
  if (!f || typeof f !== 'object') return ['not an object'];
  const problems: string[] = [];
  if (f.format !== CROSSWORD_FILE_FORMAT) problems.push(`format ${String(f.format)}`);
  if (typeof f.start !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(f.start)) problems.push('no start day');
  if (!Array.isArray(f.grids) || f.grids.length === 0) problems.push('no grids');
  return problems;
}
