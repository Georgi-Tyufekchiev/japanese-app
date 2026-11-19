import { getDatabase } from './connection';

/**
 * The daily rules read a review's or card's local day with a range over `YYYY-MM-DDTHH:MM:SS.sssZ` strings, as
 * `toISOString()` writes them (docs/db-performance.md D1). Everything the app writes has that shape; a row that came
 * in another way (an old file, an older version) is converted once. Recorded in `device_state` like the memory rule,
 * never backed up or synced; a restore, merge or sync converts what comes in (`normalizeTimestamp`).
 */
const KEY = 'timestampsIso';

const COLUMNS: [table: string, column: string][] = [
  ['review_log', 'reviewed_at'],
  ['srs_cards', 'created_at'],
  ['srs_cards', 'last_reviewed_at'],
];

const NOT_ISO = "NOT GLOB '????-??-??T??:??:??.???Z'";

export async function normalizeTimestampsOnce(): Promise<boolean> {
  const db = getDatabase();
  await db.execAsync('CREATE TABLE IF NOT EXISTS device_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM device_state WHERE key = ?', KEY);
  if (row?.value === '1') return false;
  for (const [table, column] of COLUMNS) {
    await db.runAsync(
      `UPDATE ${table} SET ${column} = strftime('%Y-%m-%dT%H:%M:%fZ', ${column})
        WHERE ${column} ${NOT_ISO} AND strftime('%Y-%m-%dT%H:%M:%fZ', ${column}) IS NOT NULL`,
    );
  }
  await db.runAsync('INSERT OR REPLACE INTO device_state (key, value) VALUES (?, ?)', KEY, '1');
  return true;
}
