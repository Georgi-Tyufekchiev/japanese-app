import type { Word, WordRow } from '@/types/kanji';

import { getDatabase } from './connection';
import type { Database } from './dbTypes';
import { toWord } from './queries';
import { recordDeletion } from './tombstones';
import { runInTransactionAsync } from './transaction';
import { knowledgeSql } from './wordStates';

/**
 * My words: words the learner picked for flashcards (from a word page, a list or an import), any
 * dictionary word including less common and kana-only ones. Their cards are the `mine` deck (the Words queue),
 * with a daily new limit of their own (`myWordsNewPerDay`); see `getFlashcardQueue`. A word put in a list joins
 * My words too (`addWordsToListIn`, `setWordInList`, `importWords`, the course lists), in the same transaction;
 * taking a word out of My words leaves its lists alone. Only My words' word cards are scheduled (`scheduledCardSql`).
 */

/** Adds words (in the given order); ones already in My words or not in the dictionary are skipped. Returns how many were added. */
export async function addMyWords(wordIds: readonly number[], now: Date = new Date()): Promise<number> {
  if (wordIds.length === 0) return 0;
  return runInTransactionAsync(getDatabase(), (txn) => addMyWordsIn(txn, wordIds, now));
}

/**
 * The words with their times, as JSON for `json_each`: distinct, in the given order, each a millisecond after the one
 * before, so the order they were added in (the order new cards come in) is kept. One statement takes them all: in
 * Onigi Reader each statement is a message to the database worker.
 */
export function timedWordsJson(wordIds: readonly number[], now: Date): string {
  const base = now.getTime();
  return JSON.stringify([...new Set(wordIds)].map((id, i) => [id, new Date(base + i).toISOString()]));
}

/** `addMyWords` inside a transaction the caller runs (Onigi Reader's Save does several things at once). */
export async function addMyWordsIn(txn: Database, wordIds: readonly number[], now: Date = new Date()): Promise<number> {
  if (wordIds.length === 0) return 0;
  const { changes } = await txn.runAsync(
    `INSERT OR IGNORE INTO my_words (word_id, added_at)
     SELECT w.id, json_extract(j.value, '$[1]')
       FROM json_each(?) j
       JOIN words w ON w.id = json_extract(j.value, '$[0]')
      ORDER BY j.key`,
    timedWordsJson(wordIds, now),
  );
  return changes;
}

/** Every word of a list into My words, in list order. Returns how many were added. */
export async function addListToMyWords(listId: number, now: Date = new Date()): Promise<number> {
  const rows = await getDatabase().getAllAsync<{ word_id: number }>(
    'SELECT word_id FROM word_list_items WHERE list_id = ? ORDER BY added_at, rowid',
    listId,
  );
  return addMyWords(
    rows.map((r) => r.word_id),
    now,
  );
}

/**
 * Takes a word out of My words (its lists keep it). A card made while it was in My words is forgotten (its logged
 * reviews stay, for statistics). A card it had before (one the app made by itself, before words came only from My
 * words) stays, with its history, unscheduled until the word is back in My words.
 */
export async function removeMyWord(wordId: number): Promise<void> {
  await runInTransactionAsync(getDatabase(), async (txn) => {
    const mine = await txn.getFirstAsync<{ card_made_here: number }>(
      `SELECT EXISTS (SELECT 1 FROM srs_cards c WHERE c.kind = 'word' AND c.ref_id = m.word_id AND c.created_at >= m.added_at)
                AS card_made_here
         FROM my_words m WHERE m.word_id = ?`,
      wordId,
    );
    await txn.runAsync('DELETE FROM my_words WHERE word_id = ?', wordId);
    await recordDeletion(txn, 'myWord', String(wordId));
    if (mine?.card_made_here) {
      await txn.runAsync("DELETE FROM srs_cards WHERE kind IN ('word', 'wordprod') AND ref_id = ?", wordId);
      await recordDeletion(txn, 'card', `word:${wordId}`);
      await recordDeletion(txn, 'card', `wordprod:${wordId}`);
    }
  });
}

/**
 * Whether `removeMyWord` would forget a flashcard with progress: one made while the word was in My words (a card is
 * made by its first review). The screen asks before such a removal.
 */
export async function removalForgetsCard(wordId: number): Promise<boolean> {
  const row = await getDatabase().getFirstAsync<{ card_made_here: number }>(
    `SELECT EXISTS (SELECT 1 FROM srs_cards c WHERE c.kind = 'word' AND c.ref_id = m.word_id AND c.created_at >= m.added_at)
              AS card_made_here
       FROM my_words m WHERE m.word_id = ?`,
    wordId,
  );
  return !!row?.card_made_here;
}

export async function isMyWord(wordId: number): Promise<boolean> {
  const row = await getDatabase().getFirstAsync<{ word_id: number }>(
    'SELECT word_id FROM my_words WHERE word_id = ?',
    wordId,
  );
  return row !== null;
}

/** Which of these words are in My words (a word with a card but not in My words is not). */
export async function myWordIdsAmong(wordIds: readonly number[]): Promise<Set<number>> {
  if (wordIds.length === 0) return new Set();
  const rows = await getDatabase().getAllAsync<{ word_id: number }>(
    'SELECT m.word_id FROM json_each(?) j JOIN my_words m ON m.word_id = j.value',
    JSON.stringify([...new Set(wordIds)]),
  );
  return new Set(rows.map((row) => row.word_id));
}

/** How many words a list has that are not in My words yet. */
export async function countListWordsNotMine(listId: number): Promise<number> {
  const row = await getDatabase().getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM word_list_items
      WHERE list_id = ? AND word_id NOT IN (SELECT word_id FROM my_words)`,
    listId,
  );
  return row?.count ?? 0;
}

/** Every word in My words, newest first, with how well each is known. */
export async function getMyWords(): Promise<Word[]> {
  const rows = await getDatabase().getAllAsync<WordRow>(
    `SELECT w.*, ${knowledgeSql('w.id')} AS knowledge
       FROM my_words m JOIN words w ON w.id = m.word_id
      ORDER BY m.added_at DESC, m.word_id DESC`,
  );
  return rows.map(toWord);
}

export async function countMyWords(): Promise<number> {
  const row = await getDatabase().getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM my_words');
  return row?.count ?? 0;
}

/** `device_state` key: the list words already joined My words on this device (`addListWordsToMyWordsOnce`). */
const LIST_WORDS_KEY = 'listWordsInMyWords';

/**
 * Every word in a list joins My words, except one with a `myWord` tombstone (the learner took it out on purpose). It
 * joins as of when it was first put in a list, not now, so a removal on another device made after that (a newer
 * tombstone) still wins the next sync (syncMerge's My words rule), and both devices running it give the same rows.
 * Running it again changes nothing. Run once per device (`addListWordsToMyWordsOnce`) and after a restore or a merge,
 * whose backup may come from before a word put in a list joined My words. Returns how many words joined.
 */
export async function addListWordsToMyWords(): Promise<number> {
  return runInTransactionAsync(getDatabase(), addListWordsToMyWordsIn);
}

/** `addListWordsToMyWords` inside a transaction the caller runs (a restore or a sync, `importUserDataFromJson`). */
export async function addListWordsToMyWordsIn(txn: Database): Promise<number> {
  const { changes } = await txn.runAsync(
    `INSERT OR IGNORE INTO my_words (word_id, added_at)
     SELECT i.word_id, MIN(i.added_at)
       FROM word_list_items i
       JOIN words w ON w.id = i.word_id
      WHERE i.word_id NOT IN (SELECT word_id FROM my_words)
        AND NOT EXISTS (SELECT 1 FROM sync_tombstones t WHERE t.entity = 'myWord' AND t.key = CAST(i.word_id AS TEXT))
      GROUP BY i.word_id`,
  );
  return changes;
}

/**
 * Once per device, from when a word put in a list started joining My words (November 2026): `addListWordsToMyWords`.
 * Recorded in `device_state` (never backed up or synced), like the memory rule. Returns how many words joined.
 */
export async function addListWordsToMyWordsOnce(): Promise<number> {
  const db = getDatabase();
  await db.execAsync('CREATE TABLE IF NOT EXISTS device_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  const done = await db.getFirstAsync<{ value: string }>('SELECT value FROM device_state WHERE key = ?', LIST_WORDS_KEY);
  if (done?.value === '1') return 0;
  return runInTransactionAsync(db, async (txn) => {
    const changes = await addListWordsToMyWordsIn(txn);
    await txn.runAsync('INSERT OR REPLACE INTO device_state (key, value) VALUES (?, ?)', LIST_WORDS_KEY, '1');
    return changes;
  });
}
