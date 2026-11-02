import type { Word, WordRow } from '@/types/kanji';

import { getDatabase } from './connection';
import type { Database } from './dbTypes';
import { toWord } from './queries';
import { recordDeletion } from './tombstones';
import { runInTransactionAsync } from './transaction';
import { knowledgeSql } from './wordStates';

/**
 * My words: words the learner picked for flashcards (from a word page, a list or an import), any
 * dictionary word including less common and kana-only ones. Their cards are the `mine` deck, with a daily
 * new limit of their own (`myWordsNewPerDay`); see `getFlashcardQueue`.
 */

/** Adds words (in the given order); ones already in My words or not in the dictionary are skipped. Returns how many were added. */
export async function addMyWords(wordIds: readonly number[], now: Date = new Date()): Promise<number> {
  if (wordIds.length === 0) return 0;
  return runInTransactionAsync(getDatabase(), (txn) => addMyWordsIn(txn, wordIds, now));
}

/** `addMyWords` inside a transaction the caller runs (Onigi Reader's Save does several things at once). */
export async function addMyWordsIn(txn: Database, wordIds: readonly number[], now: Date = new Date()): Promise<number> {
  let added = 0;
  // Distinct times keep the order they were added in, which is the order new cards come in.
  const base = now.getTime();
  for (const [i, wordId] of [...new Set(wordIds)].entries()) {
    const result = await txn.runAsync(
      `INSERT OR IGNORE INTO my_words (word_id, added_at)
       SELECT id, ? FROM words WHERE id = ?`,
      new Date(base + i).toISOString(),
      wordId,
    );
    added += result.changes;
  }
  return added;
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
 * Takes a word out of My words. A card made while it was in My words is forgotten (its logged reviews stay,
 * for statistics; a common word may later come back as a new card of the main deck). A card it had before
 * (a main-deck word saved to My words) stays, with its history, and goes back to the main deck.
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

export async function isMyWord(wordId: number): Promise<boolean> {
  const row = await getDatabase().getFirstAsync<{ word_id: number }>(
    'SELECT word_id FROM my_words WHERE word_id = ?',
    wordId,
  );
  return row !== null;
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
