import { getDatabase } from '@/services/db/connection';
import { toWord } from '@/services/db/queries';
import { getWordKnowledge, knowledgeSql } from '@/services/db/wordStates';
import type { Word, WordRow } from '@/types/kanji';

import { frequentLookups, readLookups } from '../../overlay/lookups';
import { rankTally, readTally } from '../../overlay/wordTally';

/** How many words Next to learn shows. */
export const NEXT_WORDS_SHOWN = 200;

/** The words with these ids, in this order, as the table shows them. */
async function wordsInOrder(ids: number[]): Promise<Word[]> {
  if (ids.length === 0) return [];
  const rows = await getDatabase().getAllAsync<WordRow>(
    `SELECT w.*, ${knowledgeSql('w.id')} AS knowledge
       FROM json_each(?) j JOIN words w ON w.id = j.value
      ORDER BY j.key`,
    JSON.stringify(ids),
  );
  return rows.map(toWord);
}

/**
 * Study → Words → Next to learn: the words still new to the learner (no card, not in My words, not known), most often
 * met in their own videos and songs first (the overlay's tally, overlay/wordTally.ts).
 */
export async function loadNextWords(limit = NEXT_WORDS_SHOWN): Promise<Word[]> {
  const tally = await readTally();
  const knowledge = await getWordKnowledge(Object.keys(tally).map(Number));
  return wordsInOrder(rankTally(tally, (wordId) => knowledge.get(wordId) === 'new', limit).map((r) => r.wordId));
}

/**
 * Study → Words → Looked up 3+: the words whose popup the learner opened 3 or more times and that are still new
 * (a nudge to save them; once saved or marked known they leave the list), the most looked up first.
 */
export async function loadLookedUpWords(limit = NEXT_WORDS_SHOWN): Promise<Word[]> {
  const lookups = await readLookups();
  const knowledge = await getWordKnowledge(frequentLookups(lookups, () => true, Infinity).map((r) => r.wordId));
  return wordsInOrder(frequentLookups(lookups, (wordId) => knowledge.get(wordId) === 'new', limit).map((r) => r.wordId));
}
