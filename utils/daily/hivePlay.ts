import { hiveMatches, hiveRank, HIVE_RANKS, type HivePuzzle, type HiveWord } from './hive';

/**
 * Playing 巣 Hive (docs/daily-games.md 3.3): the words found so far for the day's seven kanji. Pure; a move takes
 * kana. The puzzle stays open all day: it is over when the learner says Done or finds every word.
 */

/** The rank (index in HIVE_RANKS) from which the day counts as solved: 一人前. */
export const HIVE_SOLVED_RANK = 1;

export interface HivePlay {
  puzzle: HivePuzzle;
  /** Word ids in the order found (level words and bonus ✦ words). */
  found: number[];
  /** The learner chose Done. */
  done: boolean;
}

export const newHivePlay = (puzzle: HivePuzzle): HivePlay => ({ puzzle, found: [], done: false });

export type HiveOutcome = 'found' | 'again' | 'none';

/** A typed reading: every word it matches is found (homophones together). */
export function hiveSubmit(play: HivePlay, kana: string): { play: HivePlay; outcome: HiveOutcome; words: HiveWord[] } {
  if (hiveFinished(play)) return { play, outcome: 'none', words: [] };
  const words = hiveMatches(play.puzzle, kana);
  if (words.length === 0) return { play, outcome: 'none', words };
  const fresh = words.filter((w) => !play.found.includes(w.wordId));
  if (fresh.length === 0) return { play, outcome: 'again', words };
  return { play: { ...play, found: [...play.found, ...fresh.map((w) => w.wordId)] }, outcome: 'found', words: fresh };
}

export const hiveDone = (play: HivePlay): HivePlay => (play.done ? play : { ...play, done: true });

export interface HiveCounts {
  /** Level words found / in the puzzle. */
  found: number;
  total: number;
  /** Bonus ✦ words found / in the puzzle. */
  bonusFound: number;
  bonusTotal: number;
  /** Wide words (using many of the seven kanji) found. */
  wideFound: number;
}

export function hiveCounts(play: HivePlay): HiveCounts {
  const isFound = (w: HiveWord) => play.found.includes(w.wordId);
  return {
    found: play.puzzle.answers.filter(isFound).length,
    total: play.puzzle.answers.length,
    bonusFound: play.puzzle.bonus.filter(isFound).length,
    bonusTotal: play.puzzle.bonus.length,
    wideFound: [...play.puzzle.answers, ...play.puzzle.bonus].filter((w) => w.wide && isFound(w)).length,
  };
}

export function hivePlayRank(play: HivePlay): (typeof HIVE_RANKS)[number] {
  const { found, total } = hiveCounts(play);
  return hiveRank(found, total);
}

/** Over: Done, or every level word found. */
export const hiveFinished = (play: HivePlay): boolean => play.done || hiveCounts(play).found === play.puzzle.answers.length;

/** Won: at 一人前 or better. Recorded as soon as it is reached, while the puzzle stays open. */
export const hiveSolved = (play: HivePlay): boolean => HIVE_RANKS.indexOf(hivePlayRank(play)) >= HIVE_SOLVED_RANK;

/** Words found, plus the bonus ones. */
export function hiveScore(play: HivePlay): number {
  const c = hiveCounts(play);
  return c.found + c.bonusFound;
}

/** The level's words in あいうえお order, each with whether it was found (all shown once the game is over). */
export const hiveBoard = (play: HivePlay): { word: HiveWord; found: boolean }[] =>
  play.puzzle.answers.map((word) => ({ word, found: play.found.includes(word.wordId) }));

interface StoredHive {
  v: 1;
  puzzle: HivePuzzle;
  found: number[];
  done: boolean;
}

export function toHiveResult(play: HivePlay): { solved: boolean; finished: boolean; score: number; result: string } {
  const stored: StoredHive = { v: 1, puzzle: play.puzzle, found: play.found, done: play.done };
  return { solved: hiveSolved(play), finished: hiveFinished(play), score: hiveScore(play), result: JSON.stringify(stored) };
}

export function parseHiveResult(json: string): HivePlay | null {
  try {
    const s = JSON.parse(json) as Partial<StoredHive> | null;
    if (!s || s.v !== 1 || !s.puzzle || !Array.isArray(s.found) || !Array.isArray(s.puzzle.answers)) return null;
    return { puzzle: s.puzzle, found: s.found, done: s.done === true };
  } catch {
    return null;
  }
}
