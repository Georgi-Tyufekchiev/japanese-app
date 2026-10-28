import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { Piece } from '@/utils/sentence';

import type { Cue } from './types';

type Hint = NonNullable<Cue['ruby']>[number];

const toHiragana = (text: string) => text.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
const end = (piece: Piece) => piece.start + piece.text.length;

/**
 * The readings a subtitle file gives (漢字(かんじ), Netflix ruby; cleaned into `Cue.ruby`) put into the line's
 * breakdown (docs/pc-reader.md 6.7): the file knows how this line is read, the dictionary only guesses.
 * - A reading over exactly one piece becomes its furigana; for a word, an alternative read that way is taken instead.
 * - A reading over several whole pieces (a name the dictionary split, 山田太郎 → 山田 + 太郎) makes them one piece,
 *   not a dictionary word: it counts neither for nor against the words known.
 * - A reading that cuts through a piece is left out.
 */
export function applyReadingHints(line: SentenceBreakdown, hints: readonly Hint[] | undefined): SentenceBreakdown {
  if (!hints || hints.length === 0) return line;
  let pieces = line.pieces;
  for (const hint of hints) {
    const first = pieces.findIndex((p) => p.start === hint.start);
    const last = pieces.findIndex((p) => end(p) === hint.end);
    if (first < 0 || last < first || pieces.slice(first, last + 1).some((p) => p.kind === 'punctuation')) continue;
    const text = line.text.slice(hint.start, hint.end);
    const furigana = [{ text, reading: hint.reading }];
    let replaced: Piece;
    const only = pieces[first];
    if (first === last && only.kind === 'word') {
      const reading = toHiragana(hint.reading);
      const better = only.match.word.reading === reading ? null : only.alternatives.find((m) => toHiragana(m.word.reading) === reading);
      replaced = better
        ? { ...only, match: better, alternatives: [only.match, ...only.alternatives.filter((m) => m !== better)], furigana }
        : { ...only, furigana };
    } else if (first === last && only.kind === 'grammar') {
      replaced = { ...only, furigana };
    } else {
      replaced = { kind: 'unknown', text, start: hint.start, furigana };
    }
    pieces = [...pieces.slice(0, first), replaced, ...pieces.slice(last + 1)];
  }
  return pieces === line.pieces ? line : { ...line, pieces };
}
