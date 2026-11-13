import { NARABEKAE_CHUNKS, type NarabekaeItem, type NarabekaePuzzle } from './narabekae';

/**
 * Playing 並べ替え Narabekae (docs/daily-games.md 3.6): put each sentence's four chunks in the blanks and submit it,
 * once, as in the exam. Pure: a move is a chunk index (the screen maps drags and the keys 1–4 to it).
 * `toNarabekaeResult` is the JSON kept in `daily_results.result`, with the puzzle inside.
 */

export interface NarabekaePlay {
  puzzle: NarabekaePuzzle;
  /** The sentence being ordered. */
  current: number;
  /** Per sentence, the chunk indexes in the blanks so far, first blank first. */
  placed: number[][];
  /** Per sentence, whether it was submitted (then `placed` is the answer given). */
  submitted: boolean[];
}

export const newNarabekaePlay = (puzzle: NarabekaePuzzle): NarabekaePlay => ({
  puzzle,
  current: 0,
  placed: puzzle.items.map(() => []),
  submitted: puzzle.items.map(() => false),
});

export interface NarabekaeOutcome {
  /** All four in the sentence's order. */
  order: boolean;
  /** The chunk in the ★ blank is right (the exam's score). */
  star: boolean;
}

/** How a submitted order did. */
export function narabekaeOutcome(item: NarabekaeItem, placed: readonly number[]): NarabekaeOutcome {
  return { order: placed.length === NARABEKAE_CHUNKS && placed.every((c, i) => c === item.answer[i]), star: placed[item.star] === item.answer[item.star] };
}

export const narabekaeFinished = (play: NarabekaePlay): boolean => play.submitted.every(Boolean);

const withPlaced = (play: NarabekaePlay, order: number[]): NarabekaePlay => ({
  ...play,
  placed: play.placed.map((p, i) => (i === play.current ? order : p)),
});

/** Puts a chunk in the next empty blank; a chunk already placed moves there instead. */
export function narabekaePlace(play: NarabekaePlay, chunk: number): NarabekaePlay {
  if (play.submitted[play.current] || chunk < 0 || chunk >= NARABEKAE_CHUNKS) return play;
  const order = play.placed[play.current].filter((c) => c !== chunk);
  if (order.length >= NARABEKAE_CHUNKS) return play;
  return withPlaced(play, [...order, chunk]);
}

/** Sets the whole order at once (a drag): any distinct chunk indexes, at most four. */
export function narabekaeSetOrder(play: NarabekaePlay, order: readonly number[]): NarabekaePlay {
  if (play.submitted[play.current]) return play;
  const valid = order.filter((c, i) => c >= 0 && c < NARABEKAE_CHUNKS && order.indexOf(c) === i).slice(0, NARABEKAE_CHUNKS);
  return withPlaced(play, valid);
}

/** Takes the last placed chunk back (Backspace). */
export function narabekaeTakeBack(play: NarabekaePlay): NarabekaePlay {
  if (play.submitted[play.current] || play.placed[play.current].length === 0) return play;
  return withPlaced(play, play.placed[play.current].slice(0, -1));
}

/** Submits the current sentence once all four are placed, and moves to the next one not yet submitted. */
export function narabekaeSubmit(play: NarabekaePlay): { play: NarabekaePlay; outcome: NarabekaeOutcome | null } {
  const i = play.current;
  if (play.submitted[i] || play.placed[i].length !== NARABEKAE_CHUNKS) return { play, outcome: null };
  const submitted = play.submitted.map((s, k) => s || k === i);
  const later = [...submitted.keys()].find((k) => k > i && !submitted[k]) ?? submitted.findIndex((s) => !s);
  return {
    play: { ...play, submitted, current: later >= 0 ? later : i },
    outcome: narabekaeOutcome(play.puzzle.items[i], play.placed[i]),
  };
}

/** Moves to another sentence (to look back at one, or to skip ahead). */
export function narabekaeGoTo(play: NarabekaePlay, index: number): NarabekaePlay {
  if (index < 0 || index >= play.puzzle.items.length) return play;
  return { ...play, current: index };
}

/** Full orders and ★ chunks right so far. */
export function narabekaeCounts(play: NarabekaePlay): { orders: number; stars: number; done: number } {
  let orders = 0;
  let stars = 0;
  play.puzzle.items.forEach((item, i) => {
    if (!play.submitted[i]) return;
    const o = narabekaeOutcome(item, play.placed[i]);
    if (o.order) orders += 1;
    if (o.star) stars += 1;
  });
  return { orders, stars, done: play.submitted.filter(Boolean).length };
}

/** ★ right of five needed to count as solved (daily-games.md 4.1). */
export const NARABEKAE_SOLVED_STARS = 3;

/** The score kept is the ★ chunks right, as the exam counts them; the full orders are in the result. */
export function toNarabekaeResult(play: NarabekaePlay): { solved: boolean; finished: boolean; score: number; result: string } {
  const finished = narabekaeFinished(play);
  const { stars } = narabekaeCounts(play);
  return { solved: finished && stars >= NARABEKAE_SOLVED_STARS, finished, score: stars, result: JSON.stringify({ v: 1, ...play }) };
}

export function parseNarabekaeResult(json: string): NarabekaePlay | null {
  try {
    const s = JSON.parse(json) as Partial<NarabekaePlay> & { v?: number };
    if (!s || s.v !== 1 || !s.puzzle || !Array.isArray(s.puzzle.items)) return null;
    const n = s.puzzle.items.length;
    if (!Array.isArray(s.placed) || s.placed.length !== n || !Array.isArray(s.submitted) || s.submitted.length !== n) return null;
    if (typeof s.current !== 'number' || s.current < 0 || s.current >= n) return null;
    return { puzzle: s.puzzle, current: s.current, placed: s.placed, submitted: s.submitted };
  } catch {
    return null;
  }
}
