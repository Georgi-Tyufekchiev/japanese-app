import { getDatabase } from '@/services/db/connection';
import { toWord } from '@/services/db/queries';
import { getWordKnowledge, knowledgeSql } from '@/services/db/wordStates';
import type { Word, WordRow } from '@/types/kanji';

import { rankTally, readTally } from '../../overlay/wordTally';

/** How many words Next to learn shows. */
export const NEXT_WORDS_SHOWN = 200;

/**
 * Study → Words → Next to learn: the words still new to the learner (no card, not in My words, not known), most often
 * met in their own videos and songs first (the overlay's tally, overlay/wordTally.ts).
 */
export async function loadNextWords(limit = NEXT_WORDS_SHOWN): Promise<Word[]> {
  const tally = await readTally();
  const knowledge = await getWordKnowledge(Object.keys(tally).map(Number));
  const ranked = rankTally(tally, (wordId) => knowledge.get(wordId) === 'new', limit);
  if (ranked.length === 0) return [];
  const rows = await getDatabase().getAllAsync<WordRow>(
    `SELECT w.*, ${knowledgeSql('w.id')} AS knowledge
       FROM json_each(?) j JOIN words w ON w.id = j.value
      ORDER BY j.key`,
    JSON.stringify(ranked.map((r) => r.wordId)),
  );
  return rows.map(toWord);
}
