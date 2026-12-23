/**
 * The small loops of the lyric reels (docs/songs.md 13.5): a new word is met with its meaning, seen again in another line a
 * few cards later, then asked. And which new words are worth meeting first: the useful ones, in lines whose grammar the
 * learner has had. Pure; `utils/reelsFeed.ts` picks the cards with it.
 */

/** A word is seen again at least this many cards after it was met. */
export const AGAIN_AFTER = 3;
/** ... and asked at least this many cards after it was last seen. */
export const ASK_AFTER = 2;
/** Sights before the question. */
export const SIGHTS = 2;
/** Words in the air at once: more would push the second sight too far away. */
export const LOOP_SIZE = 4;

/** A new word on its way: met, and not asked yet. */
export interface LoopWord {
  wordId: number;
  /** The word with the meaning it was met with (`loopKey`): 前 "before" is not seen again as 前 "front". */
  key: string;
  sights: number;
  /** The card number (from 1, over the whole session) it was last on. */
  last: number;
  /** The song it was met in: it is seen again in another one when there is one. */
  slug: string;
}

export const loopKey = (wordId: number, gloss: string): string => `${wordId}:${gloss}`;

/** The word to see again now: the one waiting longest. With `full` (no room to meet another) also one waiting for its question, once more. */
export function dueAgain(loop: readonly LoopWord[], n: number, full = false): LoopWord | null {
  const due = (sights: number): LoopWord | null => oldest(loop.filter((w) => w.sights < sights && n - w.last >= AGAIN_AFTER));
  return due(SIGHTS) ?? (full ? due(SIGHTS + 1) : null);
}

/** The words that can be asked now, the one waiting longest first. */
export function dueAsk(loop: readonly LoopWord[], n: number): LoopWord[] {
  return loop.filter((w) => w.sights >= SIGHTS && n - w.last >= ASK_AFTER).sort((a, b) => a.last - b.last);
}

const oldest = (words: readonly LoopWord[]): LoopWord | null => words.reduce<LoopWord | null>((best, w) => (!best || w.last < best.last ? w : best), null);

/** The loop after card `n` showed the words `keys`. */
export function seenOn(loop: readonly LoopWord[], keys: ReadonlySet<string>, n: number): LoopWord[] {
  return loop.map((w) => (keys.has(w.key) ? { ...w, sights: w.sights + 1, last: n } : w));
}

/** What a word costs to learn now, 0 (learn it first) to 3 (it can wait). */
export type WordCost = 0 | 1 | 2 | 3;

/** Usage in the corpus from which a word on no JLPT list counts as an N4 one, and as an N3 one. */
const EVERYDAY = 1000;
const COMMON = 200;

/** By JLPT level; a word on no list (ない, ように) by how much it is used. */
export function wordCost(level: number | null, usage: number | null): WordCost {
  if (level === 5) return 0;
  if (level === 4) return 1;
  if (level === 3) return 2;
  if (level !== null) return 3;
  const used = usage ?? 0;
  return used >= EVERYDAY ? 1 : used >= COMMON ? 2 : 3;
}

/** How far a line is from the learner: its hardest new word, and one more for grammar past the lesson. */
export function lineCost(words: readonly number[], costs: ReadonlyMap<number, WordCost>, pastLesson: boolean): number {
  return Math.max(0, ...words.map((id) => costs.get(id) ?? 3)) + (pastLesson ? 1 : 0);
}
