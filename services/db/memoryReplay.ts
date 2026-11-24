import { getDatabase } from './connection';
import type { Database } from './dbTypes';

/**
 * Whether a stored memory on this device may not be what its logged reviews replay to (docs/sync.md, "How it works"):
 * a scheduling setting changed (`flashcards`, `writing`, `fsrs`: a retention, loaded parameters), a restore, a rebuild
 * that kept a due date. A sync that stores only what changed replays only the kanji and cards it touched
 * (services/db/syncDiff.ts); with this mark it replays every one, as the full rewrite always did, so the two end the
 * same. Per device in user.db `device_state` (never backed up or synced); a sync that replays everything clears it.
 */
const KEY = 'replayAllOnSync';

/** The settings areas the replays read. */
export const SCHEDULING_SETTINGS: readonly string[] = ['flashcards', 'writing', 'fsrs'];

const ENSURE_TABLE = 'CREATE TABLE IF NOT EXISTS device_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);';

/** SQL that marks it (code constants only), for a caller's own batch of statements. */
export const MARK_MEMORIES_TO_REPLAY_SQL = `${ENSURE_TABLE} INSERT OR REPLACE INTO device_state (key, value) VALUES ('${KEY}', '1');`;

/** Marks that the next sync replays every memory (one statement). */
export async function markMemoriesToReplay(db: Pick<Database, 'execAsync'> = getDatabase()): Promise<void> {
  await db.execAsync(MARK_MEMORIES_TO_REPLAY_SQL);
}

/** Whether the mark is set, clearing it: in a sync that then replays everything. */
export async function takeMemoriesToReplay(db: Pick<Database, 'execAsync' | 'getFirstAsync' | 'runAsync'>): Promise<boolean> {
  await db.execAsync(ENSURE_TABLE);
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM device_state WHERE key = ?', KEY);
  if (!row) return false;
  await db.runAsync('DELETE FROM device_state WHERE key = ?', KEY);
  return row.value === '1';
}
