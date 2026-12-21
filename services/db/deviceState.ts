import { getDatabase } from './connection';
import { readSettingObject } from './settings';

/**
 * Per-device interface state in user.db `device_state` (the table the memory rule keeps, created on demand): never
 * backed up or synced, so the iPad's sidebar choice does not follow the learner to the iPhone. Not a migration.
 */
async function ensureTable(): Promise<void> {
  await getDatabase().execAsync('CREATE TABLE IF NOT EXISTS device_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
}

const SIDEBAR_KEY = 'sidebarOpen';

/** Whether the iPad's side panel is open; open until the learner hides it. */
export async function getSidebarOpen(): Promise<boolean> {
  await ensureTable();
  const row = await getDatabase().getFirstAsync<{ value: string }>(
    'SELECT value FROM device_state WHERE key = ?',
    SIDEBAR_KEY,
  );
  return row?.value !== '0';
}

export async function setSidebarOpen(open: boolean): Promise<void> {
  await ensureTable();
  await getDatabase().runAsync(
    'INSERT OR REPLACE INTO device_state (key, value) VALUES (?, ?)',
    SIDEBAR_KEY,
    open ? '1' : '0',
  );
}

const LAST_BACKUP_KEY = 'lastBackupAt';

/**
 * When this device last made a backup (ISO; on the phone when the share sheet was used, as iOS doesn't say whether the
 * file was saved), or after a restore the date of that backup: drives the backup reminder. Per device, never in a
 * backup or a sync: it was in the synced `ui` settings, where stamping it made the whole area newer than the other
 * device's, so the next sync threw that device's changes away. An older install's value is read from there once.
 */
export async function getLastBackupAt(): Promise<string | null> {
  await ensureTable();
  const db = getDatabase();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM device_state WHERE key = ?', LAST_BACKUP_KEY);
  if (row) return row.value || null;
  const legacy = (await readSettingObject('ui')).lastBackupAt;
  const at = typeof legacy === 'string' && !Number.isNaN(Date.parse(legacy)) ? legacy : null;
  await db.runAsync('INSERT OR REPLACE INTO device_state (key, value) VALUES (?, ?)', LAST_BACKUP_KEY, at ?? '');
  return at;
}

export async function setLastBackupAt(at: string): Promise<void> {
  await ensureTable();
  await getDatabase().runAsync('INSERT OR REPLACE INTO device_state (key, value) VALUES (?, ?)', LAST_BACKUP_KEY, at);
}

const REELS_FURIGANA_KEY = 'reelsFurigana';

/** Whether the lyric reels show furigana over the lines (the gear on that screen); on until the learner turns it off. */
export async function getReelsFurigana(): Promise<boolean> {
  await ensureTable();
  const row = await getDatabase().getFirstAsync<{ value: string }>('SELECT value FROM device_state WHERE key = ?', REELS_FURIGANA_KEY);
  return row?.value !== '0';
}

export async function setReelsFurigana(on: boolean): Promise<void> {
  await ensureTable();
  await getDatabase().runAsync('INSERT OR REPLACE INTO device_state (key, value) VALUES (?, ?)', REELS_FURIGANA_KEY, on ? '1' : '0');
}
