import { breakDownTexts, type SentenceBreakdown } from '@/services/db/breakdown';
import { getWordKnowledge, setWordKnown } from '@/services/db/wordStates';
import type { WordKnowledge } from '@/types/kanji';

import { cachedBreakdown } from './breakdownCache';
import type { ApiCall } from './protocol';

/** Other possible words kept per piece: enough for the popup, without sending a track's worth of entries. */
const ALTERNATIVES = 3;

/** What each api call answers, for the client's types. */
export interface ApiResults {
  breakdown: SentenceBreakdown[];
  knowledge: [number, WordKnowledge][];
  setKnown: WordKnowledge;
}

/**
 * The `api` level (docs/pc-reader.md 6.3), run in the offscreen document over the shared services: thin
 * wrappers, so the overlay does exactly what KanjiApp's breakdown and known-word marks do.
 */
export async function runApi(request: ApiCall): Promise<ApiResults[ApiCall['call']]> {
  switch (request.call) {
    case 'breakdown':
      return cachedBreakdown(request.lines, async () =>
        (await breakDownTexts(request.lines)).map((breakdown) => ({
          ...breakdown,
          pieces: breakdown.pieces.map((piece) =>
            piece.kind === 'word' ? { ...piece, alternatives: piece.alternatives.slice(0, ALTERNATIVES) } : piece,
          ),
        })),
      );
    case 'knowledge':
      return [...(await getWordKnowledge(request.wordIds)).entries()];
    case 'setKnown':
      return setWordKnown(request.wordId, request.known);
  }
}
