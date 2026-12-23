import type { SaveDestination } from './songs';
import { getDatabase } from './connection';
import { readSettingObject } from './settings';
import { DEFAULT_EMBED_STRATEGY, parseEmbedStrategy, type EmbedStrategy } from '@/utils/youtubeBridge';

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

const REELS_TRANSLATION_KEY = 'reelsTranslation';

/** Whether the lyric reels show a line's translation under it (the rail's EN switch); on until the learner turns it off. */
export async function getReelsTranslation(): Promise<boolean> {
  await ensureTable();
  const row = await getDatabase().getFirstAsync<{ value: string }>('SELECT value FROM device_state WHERE key = ?', REELS_TRANSLATION_KEY);
  return row?.value !== '0';
}

export async function setReelsTranslation(on: boolean): Promise<void> {
  await ensureTable();
  await getDatabase().runAsync('INSERT OR REPLACE INTO device_state (key, value) VALUES (?, ?)', REELS_TRANSLATION_KEY, on ? '1' : '0');
}

const REELS_SONG_ORDER_KEY = 'reelsSongOrder';

export type ReelsSongOrder = 'album' | 'easier';

/** How the Reels home lists the songs; by album until the learner chooses Easier first. */
export async function getReelsSongOrder(): Promise<ReelsSongOrder> {
  return (await getDeviceValue(REELS_SONG_ORDER_KEY)) === 'easier' ? 'easier' : 'album';
}

export async function setReelsSongOrder(order: ReelsSongOrder): Promise<void> {
  await setDeviceValue(REELS_SONG_ORDER_KEY, order);
}

const SONG_VIDEOS_KEY = 'songVideosFixed';

/** The starter list's changed videos (`videoChanges`) were given to the songs on this phone, up to this version. */
export async function getSongVideosFixed(): Promise<number> {
  await ensureTable();
  const row = await getDatabase().getFirstAsync<{ value: string }>('SELECT value FROM device_state WHERE key = ?', SONG_VIDEOS_KEY);
  return Number(row?.value ?? 0) || 0;
}

export async function setSongVideosFixed(version: number): Promise<void> {
  await ensureTable();
  await getDatabase().runAsync('INSERT OR REPLACE INTO device_state (key, value) VALUES (?, ?)', SONG_VIDEOS_KEY, String(version));
}

const SONG_SAVE_TO_KEY = 'songSaveTo';

/** Where Save puts a word from the reels (`services/db/songs.ts` `saveSongWord`): the song's list until changed. */
export async function getSongSaveTo(): Promise<SaveDestination> {
  const value = await getDeviceValue(SONG_SAVE_TO_KEY);
  if (value === 'mine') return 'mine';
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : 'song';
}

export async function setSongSaveTo(to: SaveDestination): Promise<void> {
  await setDeviceValue(SONG_SAVE_TO_KEY, String(to));
}

/** The gap game's start-screen choices (docs/songs.md 12), kept on this device so the screen opens as it was left. */
const GAP_SOUND_KEY = 'gapSound';
const GAP_WAIT_KEY = 'gapWait';
const GAP_LEVEL_KEY = 'gapLevel';

async function getDeviceValue(key: string): Promise<string | null> {
  await ensureTable();
  const row = await getDatabase().getFirstAsync<{ value: string }>('SELECT value FROM device_state WHERE key = ?', key);
  return row?.value ?? null;
}

async function setDeviceValue(key: string, value: string): Promise<void> {
  await ensureTable();
  await getDatabase().runAsync('INSERT OR REPLACE INTO device_state (key, value) VALUES (?, ?)', key, value);
}

/** Game sound effects (and their haptics): on until the learner turns them off. */
export async function getGapSound(): Promise<boolean> {
  return (await getDeviceValue(GAP_SOUND_KEY)) !== '0';
}

export async function setGapSound(on: boolean): Promise<void> {
  await setDeviceValue(GAP_SOUND_KEY, on ? '1' : '0');
}

/** "Wait for me": the video pauses at the end of a line until the learner answers; on until turned off. */
export async function getGapWait(): Promise<boolean> {
  return (await getDeviceValue(GAP_WAIT_KEY)) !== '0';
}

export async function setGapWait(on: boolean): Promise<void> {
  await setDeviceValue(GAP_WAIT_KEY, on ? '1' : '0');
}

const GAP_LEVELS = ['one', 'all'] as const;

/** The last level played (One until chosen). */
export async function getGapLevel(): Promise<(typeof GAP_LEVELS)[number]> {
  const value = await getDeviceValue(GAP_LEVEL_KEY);
  return GAP_LEVELS.find((l) => l === value) ?? 'one';
}

export async function setGapLevel(level: (typeof GAP_LEVELS)[number]): Promise<void> {
  await setDeviceValue(GAP_LEVEL_KEY, level);
}

const GAP_VOLUME_KEY = 'gapVolume';
const GAP_SONG_KEY = 'gapSong';

/** The video volume of the gap game (0-100); `fallback` until the learner sets one. */
export async function getGapVolume(fallback: number): Promise<number> {
  const stored = await getDeviceValue(GAP_VOLUME_KEY);
  const n = stored === null ? NaN : Number(stored);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n) : fallback;
}

export async function setGapVolume(volume: number): Promise<void> {
  await setDeviceValue(GAP_VOLUME_KEY, String(Math.max(0, Math.min(100, Math.round(volume)))));
}

/** The song last played in the gap game (its id), or null. */
export async function getGapSong(): Promise<number | null> {
  const n = Number(await getDeviceValue(GAP_SONG_KEY));
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function setGapSong(songId: number): Promise<void> {
  await setDeviceValue(GAP_SONG_KEY, String(songId));
}

const VIDEO_STRATEGY_KEY = 'videoStrategy';

/** How Reels and the gap game embed the YouTube video on this phone (the Video test's "Use this one"); the default until chosen. */
export async function getVideoStrategy(): Promise<EmbedStrategy> {
  await ensureTable();
  const row = await getDatabase().getFirstAsync<{ value: string }>('SELECT value FROM device_state WHERE key = ?', VIDEO_STRATEGY_KEY);
  return parseEmbedStrategy(row?.value) ?? DEFAULT_EMBED_STRATEGY;
}

export async function setVideoStrategy(strategy: EmbedStrategy): Promise<void> {
  await ensureTable();
  await getDatabase().runAsync('INSERT OR REPLACE INTO device_state (key, value) VALUES (?, ?)', VIDEO_STRATEGY_KEY, strategy);
}

const REELS_CUES_KEY = 'reelsCues';

/** The first-time cues of Reels already seen (`utils/reelsCues.ts` reads and writes the value); null before the first. */
export async function getReelsCues(): Promise<string | null> {
  return getDeviceValue(REELS_CUES_KEY);
}

export async function setReelsCues(value: string): Promise<void> {
  await setDeviceValue(REELS_CUES_KEY, value);
}
