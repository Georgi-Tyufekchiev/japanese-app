import type { WordKnowledge } from '@/types/kanji';

import { getDatabase } from './connection';
import { recordDeletion } from './tombstones';
import { runInTransactionAsync } from './transaction';

/**
 * Known-word tracking: how well the learner knows each word, for the word page, word lists, the sentence
 * breakdown (and later the PC reader's coloured underlines and comprehension %).
 *
 * - known: its flashcard is held for weeks (FSRS stability >= KNOWN_STABILITY days), or marked known; with the
 *   setting "Known needs English to Japanese" its English -> Japanese card (`wordprod`) must be held too
 * - learning: it has a flashcard, or is in My words (it will get one); being in a list alone isn't learning,
 *   since nothing schedules it
 * - new: none of these
 *
 * Only the learner's own marks are stored (`word_states`: 'known' or 'unknown'); they win over what the
 * flashcards say. Everything else is derived, so it never goes stale.
 */

/** Days of FSRS stability after which a word counts as known (the Confident box starts here too). */
export const KNOWN_STABILITY = 21;

/** SQL: 1 when the learner asked for known words to need their English -> Japanese card too (read from the settings). */
const NEEDS_PRODUCTION_SQL = `COALESCE((SELECT CASE WHEN json_valid(s.value) THEN json_extract(s.value, '$.knownNeedsProduction') END
                                        FROM settings s WHERE s.key = 'flashcards'), 0)`;

/** SQL: the reading card of the word `wordId` is held (and, if the setting asks, so is its English -> Japanese card). */
function heldSql(wordId: string): string {
  // Aliases of their own: `wordId` may be an outer column of srs_cards (countKnownWords), which `c` would hide.
  return `(EXISTS (SELECT 1 FROM srs_cards hc WHERE hc.kind = 'word' AND hc.ref_id = ${wordId} AND hc.stability >= ${KNOWN_STABILITY})
     AND (NOT ${NEEDS_PRODUCTION_SQL}
          OR EXISTS (SELECT 1 FROM srs_cards hp WHERE hp.kind = 'wordprod' AND hp.ref_id = ${wordId} AND hp.stability >= ${KNOWN_STABILITY})))`;
}

/** SQL for the knowledge of the word whose id is `wordId` (an SQL expression). */
export function knowledgeSql(wordId: string): string {
  const learning = `(EXISTS (SELECT 1 FROM srs_cards c WHERE c.kind = 'word' AND c.ref_id = ${wordId})
       OR EXISTS (SELECT 1 FROM my_words m WHERE m.word_id = ${wordId}))`;
  return `(CASE (SELECT s.state FROM word_states s WHERE s.word_id = ${wordId})
     WHEN 'known' THEN 'known'
     WHEN 'unknown' THEN CASE WHEN ${learning} THEN 'learning' ELSE 'new' END
     ELSE CASE
       WHEN ${heldSql(wordId)} THEN 'known'
       WHEN ${learning} THEN 'learning'
       ELSE 'new'
     END
   END)`;
}

/** The knowledge of each word, by id. */
export async function getWordKnowledge(wordIds: readonly number[]): Promise<Map<number, WordKnowledge>> {
  if (wordIds.length === 0) return new Map();
  const rows = await getDatabase().getAllAsync<{ id: number; knowledge: WordKnowledge }>(
    `SELECT value AS id, ${knowledgeSql('value')} AS knowledge FROM json_each(?)`,
    JSON.stringify([...new Set(wordIds)]),
  );
  return new Map(rows.map((row) => [row.id, row.knowledge]));
}

/** How many words of each list are known, by list id (a list with none is left out). */
export async function getListKnownCounts(): Promise<Map<number, number>> {
  const rows = await getDatabase().getAllAsync<{ list_id: number; known: number }>(
    `SELECT i.list_id, COUNT(*) AS known FROM word_list_items i
      WHERE ${knowledgeSql('i.word_id')} = 'known' GROUP BY i.list_id`,
  );
  return new Map(rows.map((row) => [row.list_id, row.known]));
}

const UPSERT_SQL = `INSERT INTO word_states (word_id, state, updated_at) VALUES (?, ?, ?)
  ON CONFLICT (word_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`;

/**
 * Marks a word known (true) or not known (false), overriding what its flashcard says. Returns its
 * knowledge afterwards.
 */
export async function setWordKnown(wordId: number, known: boolean, now: Date = new Date()): Promise<WordKnowledge> {
  // Queued, so an open sync or restore can't take it down with its rollback.
  await runInTransactionAsync(getDatabase(), (db) => db.runAsync(UPSERT_SQL, wordId, known ? 'known' : 'unknown', now.toISOString()));
  return (await getWordKnowledge([wordId])).get(wordId) ?? 'new';
}

/** The learner's own mark on a word, or null when there is none and its flashcard decides (`knowledgeSql`). */
export type WordMark = 'known' | 'unknown' | null;

/** Marks a word known and says what its mark was before, for an Undo (`restoreWordMark`). */
export async function markWordKnown(wordId: number, now: Date = new Date()): Promise<WordMark> {
  return runInTransactionAsync(getDatabase(), async (db) => {
    const row = await db.getFirstAsync<{ state: 'known' | 'unknown' }>('SELECT state FROM word_states WHERE word_id = ?', wordId);
    await db.runAsync(UPSERT_SQL, wordId, 'known', now.toISOString());
    return row?.state ?? null;
  });
}

/**
 * Undoes `markWordKnown`: the word's mark is again what it was. Without one before, the row goes and leaves a tombstone,
 * so a device the mark had already synced to drops it too; writing 'unknown' instead would overrule the flashcard for good.
 */
export async function restoreWordMark(wordId: number, before: WordMark, now: Date = new Date()): Promise<void> {
  await runInTransactionAsync(getDatabase(), async (db) => {
    const marked = await db.getFirstAsync<{ updated_at: string }>('SELECT updated_at FROM word_states WHERE word_id = ?', wordId);
    // Later than the mark it undoes, even within the same millisecond: on a tie the merge keeps what was added.
    const at = new Date(Math.max(now.getTime(), marked ? Date.parse(marked.updated_at) + 1 : 0)).toISOString();
    if (before !== null) {
      await db.runAsync(UPSERT_SQL, wordId, before, at);
      return;
    }
    await db.runAsync('DELETE FROM word_states WHERE word_id = ?', wordId);
    await recordDeletion(db, 'wordState', String(wordId), at);
  });
}

/** Marks several words known (or not known) at once (Select mode in word lists). */
export async function setWordsKnown(wordIds: readonly number[], known: boolean, now: Date = new Date()): Promise<void> {
  const ids = [...new Set(wordIds)];
  if (ids.length === 0) return;
  // One statement for all the words, in one transaction (the same rows and timestamps as one setWordKnown each).
  await runInTransactionAsync(getDatabase(), (db) =>
    db.runAsync(
      `INSERT INTO word_states (word_id, state, updated_at)
       SELECT value, ?, ? FROM json_each(?) WHERE true
       ON CONFLICT (word_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`,
      known ? 'known' : 'unknown',
      now.toISOString(),
      JSON.stringify(ids),
    ),
  );
}

/** How many words are known: marked known, or held for weeks as a flashcard (and not marked unknown). */
export async function countKnownWords(): Promise<number> {
  const row = await getDatabase().getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM (
       SELECT word_id FROM word_states WHERE state = 'known'
       UNION
       SELECT c.ref_id FROM srs_cards c
        WHERE c.kind = 'word' AND ${heldSql('c.ref_id')}
          AND c.ref_id NOT IN (SELECT word_id FROM word_states WHERE state = 'unknown')
     )`,
  );
  return row?.count ?? 0;
}
