import type { Piece } from './sentence';

/** A piece of a saved line on a context card's front: the word being reviewed is the target. */
export interface ContextPart {
  text: string;
  target: boolean;
}

/**
 * A saved line split around the word a context card reviews: the breakdown's piece for that word (its match or one
 * of its alternatives), else the first place the word's spelling or reading appears. The whole line, unmarked, when
 * the word can't be found in it.
 */
export function contextParts(
  text: string,
  pieces: readonly Piece[],
  wordId: number,
  spellings: readonly (string | null)[],
): ContextPart[] {
  const piece = pieces.find(
    (p) => p.kind === 'word' && (p.match.word.id === wordId || p.alternatives.some((a) => a.word.id === wordId)),
  );
  let start = piece ? piece.start : -1;
  let length = piece ? piece.text.length : 0;
  if (start < 0) {
    for (const spelling of spellings) {
      const at = spelling ? text.indexOf(spelling) : -1;
      if (at >= 0) {
        [start, length] = [at, spelling!.length];
        break;
      }
    }
  }
  if (start < 0) return [{ text, target: false }];
  return [
    { text: text.slice(0, start), target: false },
    { text: text.slice(start, start + length), target: true },
    { text: text.slice(start + length), target: false },
  ].filter((part) => part.text.length > 0);
}
