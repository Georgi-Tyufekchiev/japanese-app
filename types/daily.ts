/** Daily games (docs/daily-games.md). KanjiApp only stores and syncs the results; the games are in Onigi Reader. */
export const DAILY_GAMES = ['nakama', 'wado', 'hive', 'chinto', 'crossword', 'narabekae'] as const;
export type DailyGame = (typeof DAILY_GAMES)[number];

export const isDailyGame = (value: unknown): value is DailyGame => DAILY_GAMES.includes(value as DailyGame);

/** JLPT level as a number: 5 (N5) .. 1 (N1). */
export type DailyLevel = 1 | 2 | 3 | 4 | 5;

export const isDailyLevel = (value: unknown): value is DailyLevel =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5;

/**
 * One game on one day at one level (`daily_results`). Finished = `finishedAt` is set (won or lost): the first try
 * counts, so a finished result is never replaced by a later one. `solved` is a win.
 */
export interface DailyResult {
  game: DailyGame;
  /**
   * The puzzle's day, local YYYY-MM-DD: the date it was made for, not when it was played (a puzzle waits until it is
   * played, docs/daily-games.md 7; `playedOn` in `utils/daily/schedule.ts` gives the day played).
   */
  day: string;
  level: DailyLevel;
  solved: boolean;
  /** The game's own score (mistakes, points, words found). */
  score: number | null;
  /** JSON text: the puzzle's answers and the learner's moves, to show it again after the dictionary changes. */
  result: string;
  finishedAt: string | null;
  updatedAt: string;
}
