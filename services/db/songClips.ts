import type { SongClip } from '@/utils/songClips';

import { getDatabase } from './connection';
import type { Database } from './dbTypes';
import { ensureSongTables } from './songs';
import { runInTransactionAsync } from './transaction';

/**
 * The videos the learner put on songs for Reels, and the app's own clips they don't want to see (docs/songs.md 20). Made on
 * demand like the liked lines: no migration and never in a sync. Every backup holds both and a restore only adds to them, so
 * there are no tombstones. A backup never holds the video files.
 */
const TABLES = `CREATE TABLE IF NOT EXISTS song_clips (
  id         TEXT PRIMARY KEY,
  lrclib_id  INTEGER NOT NULL,
  song_title TEXT NOT NULL,
  name       TEXT NOT NULL,
  video_id   TEXT,
  file       TEXT,
  width      INTEGER,
  height     INTEGER,
  fill       INTEGER NOT NULL DEFAULT 0,
  added_at   TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS hidden_clips (video_id TEXT PRIMARY KEY)`;

async function database(): Promise<Database> {
  await getDatabase().execAsync(TABLES);
  return getDatabase();
}

/** A write in a transaction of its own: a bare statement run while another is open would go with that one's rollback. */
const write = async (sql: string, ...params: (string | number | null)[]): Promise<void> => {
  await runInTransactionAsync(await database(), (db) => db.runAsync(sql, ...params));
};

interface Row {
  id: string;
  lrclib_id: number;
  song_title: string;
  name: string;
  video_id: string | null;
  file: string | null;
  width: number | null;
  height: number | null;
  fill: number;
  added_at: string;
}

const clipOf = (r: Row): SongClip => ({
  id: r.id,
  lrclibId: r.lrclib_id,
  songTitle: r.song_title,
  name: r.name,
  videoId: r.video_id,
  file: r.file,
  width: r.width,
  height: r.height,
  fill: r.fill === 1,
  addedAt: r.added_at,
});

/** All of them, in the order they were added. */
export async function getSongClips(): Promise<SongClip[]> {
  return (await (await database()).getAllAsync<Row>('SELECT * FROM song_clips ORDER BY added_at, id')).map(clipOf);
}

/** The clips of the songs in the library, by the song's row id. */
export async function getClipsBySong(): Promise<Map<number, SongClip[]>> {
  const db = await database();
  await ensureSongTables();
  const rows = await db.getAllAsync<Row & { song_id: number }>('SELECT c.*, s.id AS song_id FROM song_clips c JOIN songs s ON s.lrclib_id = c.lrclib_id ORDER BY c.added_at, c.id');
  const bySong = new Map<number, SongClip[]>();
  for (const row of rows) bySong.set(row.song_id, [...(bySong.get(row.song_id) ?? []), clipOf(row)]);
  return bySong;
}

/** What a backup holds. */
export async function allSongClips(): Promise<{ songClips: SongClip[]; hiddenClips: string[] }> {
  return { songClips: await getSongClips(), hiddenClips: [...(await getHiddenClips())].sort() };
}

/** Adds a backup's clips inside the caller's transaction; one already here stays as it is. */
export async function addSongClipsIn(db: Database, { songClips = [], hiddenClips = [] }: { songClips?: readonly SongClip[]; hiddenClips?: readonly string[] }): Promise<void> {
  if (songClips.length === 0 && hiddenClips.length === 0) return;
  await db.execAsync(TABLES);
  await db.runAsync(
    `INSERT OR IGNORE INTO song_clips (id, lrclib_id, song_title, name, video_id, file, width, height, fill, added_at)
     SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4, value ->> 5, value ->> 6, value ->> 7, value ->> 8, value ->> 9 FROM json_each(?)`,
    JSON.stringify(songClips.map((c) => [c.id, c.lrclibId, c.songTitle, c.name, c.videoId, c.file, c.width, c.height, c.fill ? 1 : 0, c.addedAt])),
  );
  await db.runAsync('INSERT OR IGNORE INTO hidden_clips (video_id) SELECT value FROM json_each(?)', JSON.stringify(hiddenClips));
}

export async function addSongClips(clips: { songClips?: readonly SongClip[]; hiddenClips?: readonly string[] }): Promise<void> {
  if (!clips.songClips?.length && !clips.hiddenClips?.length) return;
  await runInTransactionAsync(await database(), (db) => addSongClipsIn(db, clips));
}

/** The clip's video was picked again: another file, maybe of another shape. */
export async function setClipFile(id: string, { file, width, height }: Pick<SongClip, 'file' | 'width' | 'height'>): Promise<void> {
  await write('UPDATE song_clips SET file = ?, width = ?, height = ? WHERE id = ?', file, width, height, id);
}

export async function setClipFill(id: string, fill: boolean): Promise<void> {
  await write('UPDATE song_clips SET fill = ? WHERE id = ?', fill ? 1 : 0, id);
}

export async function removeSongClip(id: string): Promise<void> {
  await write('DELETE FROM song_clips WHERE id = ?', id);
}

/** The app's own clips the learner turned off, by YouTube id. */
export async function getHiddenClips(): Promise<Set<string>> {
  const rows = await (await database()).getAllAsync<{ video_id: string }>('SELECT video_id FROM hidden_clips');
  return new Set(rows.map((r) => r.video_id));
}

export async function setClipHidden(videoId: string, hidden: boolean): Promise<void> {
  await write(hidden ? 'INSERT OR IGNORE INTO hidden_clips (video_id) VALUES (?)' : 'DELETE FROM hidden_clips WHERE video_id = ?', videoId);
}
