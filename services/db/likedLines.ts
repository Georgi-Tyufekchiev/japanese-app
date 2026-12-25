import { likedKey, type LikedLine, type SavedLineSource } from '@/utils/savedLines';

import { getDatabase } from './connection';
import type { Database } from './dbTypes';
import { getSong, songListName } from './songs';
import { runInTransactionAsync } from './transaction';

/**
 * The lines behind the heart, apart from Saved lines. Made on demand like the songs: no migration and never in a sync.
 * Every backup holds them and a restore only adds to them, so there are no tombstones.
 */
const TABLE = `CREATE TABLE IF NOT EXISTS liked_lines (
  key          TEXT PRIMARY KEY,
  text         TEXT NOT NULL,
  source_kind  TEXT NOT NULL,
  source_ref   TEXT NOT NULL,
  source_title TEXT NOT NULL,
  start_ms     INTEGER,
  end_ms       INTEGER,
  liked_at     TEXT NOT NULL
)`;

async function database(): Promise<Database> {
  await getDatabase().execAsync(TABLE);
  return getDatabase();
}

interface Row {
  key: string;
  text: string;
  source_kind: string;
  source_ref: string;
  source_title: string;
  start_ms: number | null;
  end_ms: number | null;
  liked_at: string;
}

/** By its lyrics, not its video, which can be changed. */
async function songSource(songId: number) {
  const song = await getSong(songId);
  return song && { sourceKind: 'song' as const, sourceRef: `lrclib:${song.lrclibId}`, sourceTitle: songListName(song) };
}

/** The keys a line of the song may have: the first version named the video. */
async function keysOf(songId: number, lineText: string): Promise<string> {
  const song = await getSong(songId);
  const refs = song ? [`lrclib:${song.lrclibId}`, ...(song.videoId ? [song.videoId] : [])] : [];
  return JSON.stringify(refs.map((ref) => likedKey(ref, lineText)));
}

export async function isLiked(songId: number, lineText: string): Promise<boolean> {
  const keys = await keysOf(songId, lineText);
  return !!(await (await database()).getFirstAsync('SELECT 1 FROM liked_lines WHERE key IN (SELECT value FROM json_each(?))', keys));
}

/** Adds lines inside the caller's transaction; one already liked stays as it is. */
export async function addLikedLinesIn(db: Database, lines: readonly LikedLine[] | undefined): Promise<void> {
  if (!lines?.length) return;
  await db.execAsync(TABLE);
  await db.runAsync(
    `INSERT OR IGNORE INTO liked_lines (key, text, source_kind, source_ref, source_title, start_ms, end_ms, liked_at)
     SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4, value ->> 5, value ->> 6, value ->> 7 FROM json_each(?)`,
    JSON.stringify(lines.map((l) => [l.key, l.text, l.sourceKind, l.sourceRef, l.sourceTitle, l.startMs, l.endMs, l.likedAt])),
  );
}

export async function addLikedLines(lines: readonly LikedLine[] | undefined): Promise<void> {
  if (lines?.length) await runInTransactionAsync(await database(), (db) => addLikedLinesIn(db, lines));
}

export async function likeLine(like: { songId: number; lineText: string; startMs: number; endMs: number }, now: Date = new Date()): Promise<void> {
  const source = await songSource(like.songId);
  if (!source) throw new Error(`Unknown song ${like.songId}`);
  const key = likedKey(source.sourceRef, like.lineText);
  await addLikedLines([{ key, text: like.lineText, ...source, startMs: Math.round(like.startMs), endMs: Math.round(like.endMs), likedAt: now.toISOString() }]);
}

export async function removeLikedLine(key: string): Promise<void> {
  await removeKeys(JSON.stringify([key]));
}

const removeKeys = async (keys: string): Promise<void> => {
  await runInTransactionAsync(await database(), (db) => db.runAsync('DELETE FROM liked_lines WHERE key IN (SELECT value FROM json_each(?))', keys));
};

export async function unlikeLine(songId: number, lineText: string): Promise<void> {
  await removeKeys(await keysOf(songId, lineText));
}

/** Newest first. */
export async function getLikedLines(): Promise<LikedLine[]> {
  const rows = await (await database()).getAllAsync<Row>('SELECT * FROM liked_lines ORDER BY liked_at DESC, key');
  return rows.map((r) => ({
    key: r.key,
    text: r.text,
    sourceKind: r.source_kind as SavedLineSource,
    sourceRef: r.source_ref,
    sourceTitle: r.source_title,
    startMs: r.start_ms,
    endMs: r.end_ms,
    likedAt: r.liked_at,
  }));
}

export async function countLikedLines(): Promise<number> {
  const row = await (await database()).getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM liked_lines');
  return row?.n ?? 0;
}
