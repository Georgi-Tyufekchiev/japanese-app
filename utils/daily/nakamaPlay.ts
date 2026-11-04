import { NAKAMA_MISTAKES, type NakamaGroup, type NakamaPuzzle } from './nakama';

/**
 * Playing 仲間 Nakama (docs/daily-games.md 3.1): select four of the sixteen words and submit; four mistakes are allowed.
 * Pure: a move is four word ids. `toNakamaResult` is the JSON kept in `daily_results.result`, with the puzzle inside.
 */

export interface NakamaPlay {
  puzzle: NakamaPuzzle;
  /** Group indexes in the order the learner found them (revealed ones follow after a loss). */
  found: number[];
  /** Groups shown after a loss rather than found. */
  revealed: number[];
  mistakes: number;
  /** Every submitted set, as the groups its four words belong to (the share grid), in order. */
  guesses: { words: number[]; groups: number[] }[];
}

export const newNakamaPlay = (puzzle: NakamaPuzzle): NakamaPlay => ({ puzzle, found: [], revealed: [], mistakes: 0, guesses: [] });

export type NakamaOutcome = 'correct' | 'oneAway' | 'wrong' | 'repeat' | 'ignored';

const sameSet = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((id) => b.includes(id));

/** The group a word is in. */
export const groupOf = (puzzle: NakamaPuzzle, wordId: number): number => puzzle.groups.findIndex((g) => g.members.includes(wordId));

/** Word ids still on the board (not in a found or revealed group). */
export function remainingWords(play: NakamaPlay): number[] {
  const out = new Set([...play.found, ...play.revealed].flatMap((g) => play.puzzle.groups[g].members));
  return play.puzzle.tiles.map((t) => t.wordId).filter((id) => !out.has(id));
}

export const nakamaLost = (play: NakamaPlay): boolean => play.mistakes >= NAKAMA_MISTAKES;
export const nakamaWon = (play: NakamaPlay): boolean => play.found.length === play.puzzle.groups.length;
export const nakamaFinished = (play: NakamaPlay): boolean => nakamaWon(play) || nakamaLost(play);
export const mistakesLeft = (play: NakamaPlay): number => Math.max(0, NAKAMA_MISTAKES - play.mistakes);

/** Submits four words. A set tried before costs nothing; a set with three of one group is "one away". */
export function nakamaSubmit(play: NakamaPlay, selection: readonly number[]): { play: NakamaPlay; outcome: NakamaOutcome } {
  const ids = [...new Set(selection)];
  const open = new Set(remainingWords(play));
  if (nakamaFinished(play) || ids.length !== 4 || !ids.every((id) => open.has(id))) return { play, outcome: 'ignored' };
  if (play.guesses.some((g) => sameSet(g.words, ids))) return { play, outcome: 'repeat' };
  const groups = ids.map((id) => groupOf(play.puzzle, id));
  const guesses = [...play.guesses, { words: ids, groups }];
  const exact = play.puzzle.groups.findIndex((g) => sameSet(g.members, ids));
  if (exact >= 0) {
    const found = [...play.found, exact];
    return { play: { ...play, guesses, found }, outcome: 'correct' };
  }
  const oneAway = play.puzzle.groups.some((g, i) => !play.found.includes(i) && ids.filter((id) => g.members.includes(id)).length === 3);
  const mistakes = play.mistakes + 1;
  const next: NakamaPlay = { ...play, guesses, mistakes };
  if (mistakes >= NAKAMA_MISTAKES) {
    // Lost: the groups not found are shown, easiest first.
    next.revealed = play.puzzle.groups.map((_, i) => i).filter((i) => !play.found.includes(i));
  }
  return { play: next, outcome: oneAway ? 'oneAway' : 'wrong' };
}

/** The groups in the order they appear on the board's top: found ones as found, then revealed. */
export const shownGroups = (play: NakamaPlay): { index: number; group: NakamaGroup; revealed: boolean }[] => [
  ...play.found.map((index) => ({ index, group: play.puzzle.groups[index], revealed: false })),
  ...play.revealed.map((index) => ({ index, group: play.puzzle.groups[index], revealed: true })),
];

/** Fewer mistakes is better; the score kept is the number of mistakes. */
export function toNakamaResult(play: NakamaPlay): { solved: boolean; finished: boolean; score: number; result: string } {
  return { solved: nakamaWon(play), finished: nakamaFinished(play), score: play.mistakes, result: JSON.stringify({ v: 1, ...play }) };
}

export function parseNakamaResult(json: string): NakamaPlay | null {
  try {
    const s = JSON.parse(json) as Partial<NakamaPlay> & { v?: number };
    if (!s || s.v !== 1 || !s.puzzle || !Array.isArray(s.puzzle.groups) || !Array.isArray(s.puzzle.tiles)) return null;
    if (!Array.isArray(s.found) || !Array.isArray(s.revealed) || !Array.isArray(s.guesses) || typeof s.mistakes !== 'number') return null;
    return { puzzle: s.puzzle, found: s.found, revealed: s.revealed, mistakes: s.mistakes, guesses: s.guesses };
  } catch {
    return null;
  }
}
