import type { Sense } from '@/types/kanji';
import type { Piece } from '@/utils/sentence';
import { matchSense } from '@/utils/senseMatch';

/**
 * The sense that fits this line (docs/breakdown.md 7.8, Q11): the word's sense that the line's English shows, by
 * `matchSense` with the senses of the line's other words (another entry's) as `others`, as the gate measured it. The
 * English is the video's own track or the song's own translation, never the AI's (the caller passes only those).
 */
export function fittingSense(pieces: readonly Piece[], pieceIndex: number, english: string | null | undefined): number | null {
  const piece = pieces[pieceIndex];
  if (!english || piece?.kind !== 'word') return null;
  const entry = Math.floor(piece.match.word.id / 100);
  const others = pieces.flatMap((p) => (p.kind === 'word' && Math.floor(p.match.word.id / 100) !== entry ? [p.match.word.senses] : []));
  return matchSense(piece.match.word.senses, english, others);
}

/** The senses the popup lists: the fitting one first (marked), then the others in the dictionary's order. */
export function sensesInOrder(senses: readonly Sense[], fit: number | null, count: number): { sense: Sense; fits: boolean }[] {
  const order = fit === null || fit >= senses.length ? senses.map((_, i) => i) : [fit, ...senses.map((_, i) => i).filter((i) => i !== fit)];
  return order.slice(0, count).map((i) => ({ sense: senses[i], fits: i === fit }));
}
