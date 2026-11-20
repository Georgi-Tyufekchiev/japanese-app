import { getDatabase } from './connection';

/**
 * The daily rules read a review's or card's local day with a range over `YYYY-MM-DDTHH:MM:SS.sssZ` strings, as
 * `toISOString()` writes them (docs/db-performance.md D1). Everything the app writes has that shape; a row that came
 * in another way (an old file, an older version) is converted once. Recorded in `device_state` like the memory rule,
 * never backed up or synced; a restore, merge or sync converts what comes in (`normalizeTimestamp`).
 */
const KEY = 'timestampsIso';
/** The writing columns the replay compares with `reviewed_at`; their own key so devices already converted run them too. */
const KEY_WRITING = 'timestampsIso2';

const COLUMNS: [table: string, column: string][] = [
  ['review_log', 'reviewed_at'],
  ['srs_cards', 'created_at'],
  ['srs_cards', 'last_reviewed_at'],
];

const WRITING_COLUMNS: [table: string, column: string][] = [
  ['writing_progress', 'updated_at'],
  ['writing_progress', 'last_review'],
];

const NOT_ISO = "NOT GLOB '????-??-??T??:??:??.???Z'";
const ISO = "strftime('%Y-%m-%dT%H:%M:%fZ'";

async function convert(columns: [string, string][]): Promise<void> {
  const db = getDatabase();
  for (const [table, column] of columns) {
    await db.runAsync(
      `UPDATE ${table} SET ${column} = ${ISO}, ${column})
        WHERE ${column} ${NOT_ISO} AND ${ISO}, ${column}) IS NOT NULL`,
    );
  }
}

export async function normalizeTimestampsOnce(): Promise<boolean> {
  const db = getDatabase();
  await db.execAsync('CREATE TABLE IF NOT EXISTS device_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  let ran = false;
  const done = async (key: string) =>
    (await db.getFirstAsync<{ value: string }>('SELECT value FROM device_state WHERE key = ?', key))?.value === '1';
  const mark = (key: string) => db.runAsync('INSERT OR REPLACE INTO device_state (key, value) VALUES (?, ?)', key, '1');
  if (!(await done(KEY))) {
    await convert(COLUMNS);
    await mark(KEY);
    ran = true;
  }
  if (!(await done(KEY_WRITING))) {
    await convert(WRITING_COLUMNS);
    // manual_memory is JSON: its lastReview is the one time the replay compares.
    const last = "json_extract(manual_memory, '$.lastReview')";
    await db.runAsync(
      `UPDATE writing_progress SET manual_memory = json_set(manual_memory, '$.lastReview', ${ISO}, ${last}))
        WHERE manual_memory IS NOT NULL AND json_valid(manual_memory) AND ${last} ${NOT_ISO} AND ${ISO}, ${last}) IS NOT NULL`,
    );
    await mark(KEY_WRITING);
    ran = true;
  }
  return ran;
}
