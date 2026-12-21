import type { SongPiece } from './reelsFeed';

/**
 * What the lyric reels remember between cards and sessions (docs/songs.md 13.1): when each line group was last shown,
 * the last quiz result of each word, and when a missed question comes back. Pure: the caller passes the time and the
 * random function (never `Math.random` or `Date.now` here).
 */

/** group key (`${slug}:${firstIndex}`) -> when it was last shown (ms). */
export type GroupSeen = ReadonlyMap<string, number>;

export interface WordQuizResult {
  result: 'right' | 'wrong';
  /** ms */
  at: number;
}
/** wordId -> the last quiz (or Remember) result of the word. */
export type WordQuiz = ReadonlyMap<number, WordQuizResult>;

/** What a new session needs from the last one. */
export interface SessionStart {
  /** The last 20 group keys shown, oldest first. */
  lastKeys: string[];
}

/** How many group keys the next session starts away from. */
export const LAST_KEYS = 20;
/** A missed question comes back this many cards later, at least and at most. */
export const RETURN_MIN = 5;
export const RETURN_MAX = 8;

/**
 * The word to blank in a line's quiz, by need: a word last answered wrong first (the most recent miss first), then a
 * word never asked, then the one asked longest ago; ties by `rand`. null for no candidates. One `rand()` is drawn per
 * candidate, so the same seed gives the same pick.
 */
export function quizWordByNeed(candidates: readonly SongPiece[], wordQuiz: WordQuiz | null | undefined, rand: () => number): SongPiece | null {
  const ranked = candidates.map((piece) => {
    const last = piece.wordId == null ? undefined : wordQuiz?.get(piece.wordId);
    // group 0: missed (latest first), 1: never asked, 2: answered right (oldest first)
    const group = last?.result === 'wrong' ? 0 : last ? 2 : 1;
    const when = last ? (group === 0 ? -last.at : last.at) : 0;
    return { piece, group, when, tie: rand() };
  });
  ranked.sort((a, b) => a.group - b.group || a.when - b.when || a.tie - b.tie);
  return ranked.length ? ranked[0].piece : null;
}

/**
 * The list with the groups never shown first (in the order they came), then the shown ones, the one shown longest ago
 * first (equal times keep their order). The same items; nothing is dropped.
 */
export function rankGroups<T extends { key: string }>(list: readonly T[], groupSeen: GroupSeen | null | undefined): T[] {
  if (!groupSeen || groupSeen.size === 0) return list.slice();
  const never: T[] = [];
  const seen: { item: T; at: number; n: number }[] = [];
  list.forEach((item, n) => {
    const at = groupSeen.get(item.key);
    if (at === undefined) never.push(item);
    else seen.push({ item, at, n });
  });
  seen.sort((a, b) => a.at - b.at || a.n - b.n);
  return [...never, ...seen.map((s) => s.item)];
}

/** The place (an index) where a question missed at `index` comes back: 5 to 8 cards later. */
export function returnSlot(index: number, rand: () => number): number {
  return index + RETURN_MIN + Math.floor(rand() * (RETURN_MAX - RETURN_MIN + 1));
}

/** The word ids last missed, the most recent miss first (ties by id), for the next session's first quiz slots. */
export function startQuizWords(wordQuiz: WordQuiz | null | undefined, limit = 20): number[] {
  if (!wordQuiz) return [];
  const missed: { id: number; at: number }[] = [];
  for (const [id, r] of wordQuiz) if (r.result === 'wrong') missed.push({ id, at: r.at });
  missed.sort((a, b) => b.at - a.at || a.id - b.id);
  return missed.slice(0, limit).map((m) => m.id);
}
