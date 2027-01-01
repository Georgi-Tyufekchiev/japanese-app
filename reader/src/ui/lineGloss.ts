import type { SentenceBreakdown } from '@/services/db/breakdown';
import { sentenceCards } from '@/utils/sentenceCard';

import { phraseRanges, sentenceParts } from '../study/sentenceLayout';
import { gloss, type ContentPiece } from './gloss';

type Line = Pick<SentenceBreakdown, 'pieces' | 'phrases'>;
const kept = new WeakMap<Line, ReadonlyMap<number, string>>();

/** What the sentence card says of the phrases that are one word and nothing else, by piece. */
function saidOfPhrases(line: Line): ReadonlyMap<number, string> {
  const before = kept.get(line);
  if (before) return before;
  const said = new Map<number, string>();
  const cards = sentenceCards(line.pieces, { phrases: line.phrases });
  sentenceParts(line.pieces).forEach((part, n) =>
    phraseRanges(line.pieces, part, cards[n].phrases).forEach((range, p) => {
      const english = cards[n].phrases[p].english;
      if (range.length === 1 && english && line.pieces[range[0]].kind === 'word') said.set(range[0], english);
    }),
  );
  kept.set(line, said);
  return said;
}

/** A piece's few words of English on its line: the card's where the word is a phrase by itself, so the two never differ. */
export const glossIn = (line: Line, index: number): string => saidOfPhrases(line).get(index) ?? gloss(line.pieces[index] as ContentPiece);
