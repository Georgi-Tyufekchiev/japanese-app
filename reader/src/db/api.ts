import { breakDownTexts, type SentenceBreakdown } from '@/services/db/breakdown';
import { addMyWords, isMyWord } from '@/services/db/myWords';
import { addWordsToList, createCustomList, getCustomLists, getWordListIds } from '@/services/db/queries';
import { getWordKnowledge, setWordKnown } from '@/services/db/wordStates';
import type { WordKnowledge } from '@/types/kanji';

import { cachedBreakdown } from './breakdownCache';
import type { ApiCall } from './protocol';

/** Other possible words kept per piece: enough for the popup, without sending a track's worth of entries. */
const ALTERNATIVES = 3;

/** What each api call answers, for the client's types. */
/** Where a word is, and the lists it could go to. */
export interface WordPlaces {
  myWords: boolean;
  inLists: number[];
  lists: { id: number; name: string; wordCount: number }[];
}

export interface ApiResults {
  breakdown: SentenceBreakdown[];
  knowledge: [number, WordKnowledge][];
  setKnown: WordKnowledge;
  places: WordPlaces;
  save: WordPlaces;
}

async function placesOf(wordId: number): Promise<WordPlaces> {
  const [myWords, memberships, lists] = await Promise.all([isMyWord(wordId), getWordListIds(), getCustomLists()]);
  return {
    myWords,
    inLists: memberships.get(wordId) ?? [],
    lists: lists.map((l) => ({ id: l.id, name: l.name, wordCount: l.wordCount })),
  };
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
    case 'places':
      return placesOf(request.wordId);
    case 'save': {
      const listIds = [...request.listIds];
      if (request.newList) listIds.push(await createCustomList(request.newList));
      if (request.myWords) await addMyWords([request.wordId]);
      for (const listId of new Set(listIds)) await addWordsToList(listId, [request.wordId]);
      return placesOf(request.wordId);
    }
  }
}
