import { getDatabase } from './connection';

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
