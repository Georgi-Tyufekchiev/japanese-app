import { getDatabase } from './connection';
import { replayFlashcardsAfterSync } from './flashcards';
import { writingResetAtSql } from './tombstones';
import { runInTransactionAsync } from './transaction';
import { replayWritingIn } from './writing';

/**
 * Which scheduling rule this device's stored flashcard memories were computed with. When the rule changes, every card
 * is replayed from the review log once (as after a sync), so the memories and due dates follow the new rule at once
 * instead of only on the next sync that brings a change.
 *
 * 2: only a card's first rating of a day moves its memory (`holdSameDay`, KanjiApp 2.13.1).
 * 3: after a Back to New, a kanji is replayed even if its row counts reviews from before it (`replayWriting`).
 */
export const MEMORY_RULE = 3;

const KEY = 'memoryRule';

/**
 * Kept in a table of its own, created here, never backed up or synced: it describes this database's stored
 * memories, not the learner's data. In the settings table it would travel by sync, and an app version still on
 * the old rule would take it from one already on the new one, then skip the switch when updated. Not a migration,
 * because a schema bump would stop KanjiApp and Onigi Reader linking until both are updated. A restore replays on its
 * own (services/db/backup.ts), since the backup's memories may be from an older rule.
 */
async function ensureTable(): Promise<void> {
  await getDatabase().execAsync('CREATE TABLE IF NOT EXISTS device_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
}

/**
 * The kanji ever sent back to New: the only writing memories rule 3 works out differently, so the only ones replayed.
 */
async function replayResetKanji(): Promise<void> {
  const db = getDatabase();
  const rows = await db.getAllAsync<{ kanji_id: number }>(
    `SELECT kanji_id FROM writing_progress WHERE ${writingResetAtSql('kanji_id')} <> ''`,
  );
  if (rows.length === 0) return;
  await runInTransactionAsync(db, (txn) => replayWritingIn(txn, new Set(rows.map((r) => r.kanji_id))));
}

/**
 * Replays every flashcard under the current rule if this device has not yet; returns whether it did. The rule is
 * recorded even when the replay fails (the error is passed on), so a replay that keeps failing, such as on a review
 * row it cannot read, never reruns behind the splash at every launch; the next sync or restore replays again.
 */
export async function applyMemoryRuleOnce(): Promise<boolean> {
  await ensureTable();
  const db = getDatabase();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM device_state WHERE key = ?', KEY);
  if (Number(row?.value) >= MEMORY_RULE) return false;
  try {
    await replayFlashcardsAfterSync();
    await replayResetKanji();
  } finally {
    await db.runAsync('INSERT OR REPLACE INTO device_state (key, value) VALUES (?, ?)', KEY, String(MEMORY_RULE));
  }
  return true;
}
