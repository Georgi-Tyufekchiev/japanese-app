import type { DailyLevel } from '@/types/daily';

import { foldKana, isKanjiChar, type DailyKanji } from './levels';
import type { WadoCompound, WadoDay, WadoPuzzle } from './wado';

/**
 * Playing Wadō (docs/daily-games.md 3.2): the three puzzles of a day, the guesses, hints and reveals, and the score.
 * Pure: moves take a kanji or kana, never key events, so any screen can draw it. `toWadoResult` is the JSON kept in
 * `daily_results.result`; it holds the puzzles themselves, so an old result shows again after a dictionary rebuild.
 */

/** The hints: one compound's reading, then the kanji's meaning. */
export const WADO_HINTS = 2;
export const WADO_PUZZLE_POINTS = 100;
export const WADO_HINT_COST = 25;
export const WADO_MISS_COST = 10;
/** A solved puzzle always scores at least this much. */
export const WADO_SOLVED_FLOOR = 20;

export type WadoStatus = 'open' | 'solved' | 'revealed';

export interface WadoProgress {
  /** Wrong kanji tried, in order. */
  guesses: string[];
  hints: number;
  status: WadoStatus;
}

export interface WadoPlay {
  day: string;
  level: DailyLevel;
  puzzles: WadoPuzzle[];
  progress: WadoProgress[];
}

export const newWadoPlay = (day: WadoDay): WadoPlay => ({
  day: day.day,
  level: day.level,
  puzzles: day.puzzles,
  progress: day.puzzles.map(() => ({ guesses: [], hints: 0, status: 'open' as const })),
});

const withProgress = (play: WadoPlay, index: number, next: WadoProgress): WadoPlay => ({
  ...play,
  progress: play.progress.map((p, i) => (i === index ? next : p)),
});

/** The first kanji of what was typed; null when there is none. */
export const guessedKanji = (input: string): string | null => {
  const first = [...input.trim()][0];
  return first !== undefined && isKanjiChar(first) ? first : null;
};

/** A guess at puzzle `index`: correct, or a miss that is kept (the same wrong kanji twice costs once). */
export function wadoGuess(play: WadoPlay, index: number, input: string): { play: WadoPlay; outcome: 'correct' | 'wrong' | 'ignored' } {
  const puzzle = play.puzzles[index];
  const progress = play.progress[index];
  const kanji = guessedKanji(input);
  if (!puzzle || !progress || progress.status !== 'open' || kanji === null) return { play, outcome: 'ignored' };
  if (kanji === puzzle.centre) return { play: withProgress(play, index, { ...progress, status: 'solved' }), outcome: 'correct' };
  if (progress.guesses.includes(kanji)) return { play, outcome: 'ignored' };
  return { play: withProgress(play, index, { ...progress, guesses: [...progress.guesses, kanji] }), outcome: 'wrong' };
}

export function wadoHint(play: WadoPlay, index: number): WadoPlay {
  const progress = play.progress[index];
  if (!progress || progress.status !== 'open' || progress.hints >= WADO_HINTS) return play;
  return withProgress(play, index, { ...progress, hints: progress.hints + 1 });
}

/** Gives up on a puzzle: the answer is shown and it scores nothing. */
export function wadoReveal(play: WadoPlay, index: number): WadoPlay {
  const progress = play.progress[index];
  if (!progress || progress.status !== 'open') return play;
  return withProgress(play, index, { ...progress, status: 'revealed' });
}

/** The compound whose reading the first hint gives: the one most used, the easiest to recognise. */
export const hintCompound = (puzzle: WadoPuzzle): WadoCompound =>
  [...puzzle.compounds].sort((a, b) => b.usage - a.usage || a.wordId - b.wordId)[0];

/** What the hints given so far say (none, then the reading, then also the meaning). */
export function wadoHintLines(puzzle: WadoPuzzle, hints: number): string[] {
  const lines: string[] = [];
  if (hints >= 1) {
    const c = hintCompound(puzzle);
    lines.push(`${c.word} is read ${c.reading}`);
  }
  if (hints >= 2) lines.push(`The kanji means ${puzzle.meanings.slice(0, 3).join(', ')}`);
  return lines;
}

export function wadoPuzzleScore(progress: WadoProgress): number {
  if (progress.status !== 'solved') return 0;
  const cost = progress.hints * WADO_HINT_COST + progress.guesses.length * WADO_MISS_COST;
  return Math.max(WADO_SOLVED_FLOOR, WADO_PUZZLE_POINTS - cost);
}

export const wadoScore = (play: WadoPlay): number => play.progress.reduce((sum, p) => sum + wadoPuzzleScore(p), 0);
export const wadoMaxScore = (play: WadoPlay): number => play.puzzles.length * WADO_PUZZLE_POINTS;
/** Every puzzle answered or given up. */
export const wadoFinished = (play: WadoPlay): boolean => play.progress.every((p) => p.status !== 'open');
/** Won: every puzzle solved (giving up on one is a finished game, not a solved one). */
export const wadoSolved = (play: WadoPlay): boolean => play.progress.every((p) => p.status === 'solved');
/** The first puzzle still open from `from` on (wrapping), or null. */
export const wadoNextOpen = (play: WadoPlay, from = 0): number | null => {
  const n = play.progress.length;
  for (let k = 0; k < n; k++) {
    const i = (from + k) % n;
    if (play.progress[i].status === 'open') return i;
  }
  return null;
};

/**
 * The kanji a typed reading (romaji already turned into kana) could be: on'yomi (katakana) or the stem of a kun'yomi
 * (before the '.'), compared in hiragana. They come in the order of `kanji`.
 */
export function kanjiByReading(kanji: readonly DailyKanji[], reading: string): string[] {
  const target = foldKana(reading.trim());
  if (target === '') return [];
  const stems = (k: DailyKanji) => [...k.onyomi, ...k.kunyomi].map((r) => foldKana(r.replace(/^-|-$/g, '').split('.')[0]));
  return kanji.filter((k) => stems(k).includes(target)).map((k) => k.literal);
}

interface StoredWado {
  v: 1;
  day: string;
  level: DailyLevel;
  puzzles: WadoPuzzle[];
  progress: WadoProgress[];
}

/** What to save: `finished` when the game is over; `solved` when every puzzle was solved. */
export function toWadoResult(play: WadoPlay): { solved: boolean; finished: boolean; score: number; result: string } {
  const stored: StoredWado = { v: 1, day: play.day, level: play.level, puzzles: play.puzzles, progress: play.progress };
  return { solved: wadoSolved(play), finished: wadoFinished(play), score: wadoScore(play), result: JSON.stringify(stored) };
}

/** The play a saved result describes; null when it isn't one (an older or foreign result). */
export function parseWadoResult(json: string): WadoPlay | null {
  try {
    const s = JSON.parse(json) as Partial<StoredWado> | null;
    if (!s || s.v !== 1 || typeof s.day !== 'string' || !Array.isArray(s.puzzles) || !Array.isArray(s.progress)) return null;
    if (s.puzzles.length === 0 || s.puzzles.length !== s.progress.length) return null;
    return { day: s.day, level: s.level as DailyLevel, puzzles: s.puzzles, progress: s.progress };
  } catch {
    return null;
  }
}
