import { breakDownTexts, type SentenceBreakdown } from '@/services/db/breakdown';
import { getDatabase } from '@/services/db/connection';
import { addMyWordsIn } from '@/services/db/myWords';
import { deleteSavedLine, getMinedLineKeys, getSavedLine, saveLine, saveLineIn } from '@/services/db/savedLines';
import { addWordsToListIn, createCustomListIn, getWordsPlaces } from '@/services/db/queries';
import { runInTransactionAsync } from '@/services/db/transaction';
import { getWordKnowledge, setWordKnown, setWordsKnown } from '@/services/db/wordStates';
import type { WordKnowledge } from '@/types/kanji';

import { readLists } from '../study/lists/order';
import { fromBase64, toBase64 } from '../clips/base64';
import { CLIP_LIMITS } from '../clips/plan';
import { deleteClip, isWebm, openClipDirectory, readClip, writeClip } from '../clips/clipStore';
import { cachedBreakdown } from './breakdownCache';
import type { ApiCall } from './protocol';

/** Other possible words kept per piece: enough for the popup, without sending a track's worth of entries. */
const ALTERNATIVES = 3;

/** What each api call answers, for the client's types. */
/** Where the words all are, and the lists they could go to. */
export interface WordPlaces {
  myWords: boolean;
  inLists: number[];
  lists: { id: number; name: string; wordCount: number }[];
}

export interface ApiResults {
  breakdown: SentenceBreakdown[];
  knowledge: [number, WordKnowledge][];
  setKnown: WordKnowledge;
  setKnownMany: [number, WordKnowledge][];
  places: WordPlaces;
  save: WordPlaces;
  /** The saved line's key, and whether this save made it (only then may Undo take it back). */
  saveLine: { key: string; created: boolean };
  minedKeys: string[];
  deleteLine: null;
  /** Whether the clip was kept (the line exists and the bytes are a clip). */
  saveClip: boolean;
  getClip: string | null;
}

async function placesOf(wordIds: readonly number[]): Promise<WordPlaces> {
  // Two statements, whatever the number of words (each is a message to the database worker).
  const [where, lists] = await Promise.all([getWordsPlaces(wordIds), readLists()]);
  return { ...where, lists: lists.map((l) => ({ id: l.id, name: l.name, wordCount: l.wordCount })) };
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
    case 'setKnownMany':
      await setWordsKnown(request.wordIds, request.known);
      return [...(await getWordKnowledge(request.wordIds)).entries()];
    case 'places':
      return placesOf(request.wordIds);
    case 'save': {
      if (request.wordIds.length === 0) return placesOf([]);
      const { wordIds, line } = request;
      // All or nothing: a failure part way doesn't leave a word in some of the places chosen.
      // A list chosen earlier can be gone by now (deleted, or a sync gave it a new id): it is left out, so the rest
      // still saves instead of the whole save failing on the list's foreign key.
      await runInTransactionAsync(getDatabase(), async (txn) => {
        const existing = new Set((await txn.getAllAsync<{ id: number }>('SELECT id FROM custom_lists')).map((l) => l.id));
        const listIds = request.listIds.filter((id) => existing.has(id));
        if (request.newList) listIds.push(await createCustomListIn(txn, request.newList));
        if (request.myWords) await addMyWordsIn(txn, wordIds);
        for (const listId of new Set(listIds)) await addWordsToListIn(txn, listId, wordIds);
        if (line) await saveLineIn(txn, { ...line, translationBy: line.translationBy ?? null, card: null, wordId: wordIds[0] });
      });
      return placesOf(wordIds);
    }
    case 'saveLine': {
      const { key, created } = await saveLine({ ...request.line, translationBy: request.line.translationBy ?? null, card: null, wordId: null });
      return { key, created };
    }
    case 'minedKeys':
      return getMinedLineKeys(request.sourceKind, request.sourceRef);
    case 'deleteLine': {
      // Only a line mined on its own: what Undo takes back. A line kept with a word goes in KanjiApp or Study.
      const line = await getSavedLine(request.key);
      if (line && line.wordId === null) {
        await deleteSavedLine(request.key);
        // The line's sound goes with it; a missing clips folder (a test, a browser with no OPFS) is no reason to fail.
        try {
          await deleteClip(await openClipDirectory(), request.key);
        } catch {
          // No clip to delete.
        }
      }
      return null;
    }
    case 'saveClip': {
      // Only the sound of a line that is saved, and only a clip: a page cannot write other files here.
      if (!(await getSavedLine(request.key))) return false;
      const bytes = fromBase64(request.data);
      if (!isWebm(bytes) || bytes.length > CLIP_LIMITS.maxBytes) return false;
      await writeClip(await openClipDirectory(), request.key, bytes);
      return true;
    }
    case 'getClip': {
      const bytes = await readClip(await openClipDirectory(), request.key);
      return bytes ? toBase64(bytes) : null;
    }
  }
}
