import { isHumanTranslation } from '@/utils/learningEvidence';
import { songKey } from '@/utils/songHints';
import { rawSongLines } from '@/utils/songLines';
import { MAX_ASKED, type SongAsk, type SongReason } from '@/utils/songWire';

import { getDatabase } from './connection';
import { getSongTranslation } from './songTranslations';
import { runInTransactionAsync } from './transaction';

/**
 * The songs whose English the learner asked the PC for (docs/songs.md 18): one row per song, made on demand like `song_hints`.
 * Device-local: no schema version, never in a backup or a sync, no tombstones. A row with a `problem` has ended and is not
 * wanted any more. `deleteSong` deletes it.
 */

export async function ensureSongRequestsTable(): Promise<void> {
  await getDatabase().execAsync(
    `CREATE TABLE IF NOT EXISTS song_requests (
       song_id  INTEGER PRIMARY KEY,
       source   TEXT NOT NULL,
       song_key TEXT NOT NULL,
       asked_at TEXT NOT NULL,
       problem  TEXT
     )`,
  );
}

export interface SongRequest extends SongAsk {
  songId: number;
  askedAt: string;
  problem: SongReason | null;
}

export type AskResult = 'ok' | 'no-song' | 'no-lyrics' | 'full';

/** A write that waits its turn, so an open transaction's rollback can't take it. Never from inside a transaction. */
const write = (sql: string, ...params: (string | number | null)[]) => runInTransactionAsync(getDatabase(), (txn) => txn.runAsync(sql, ...params));

/** What would be asked for the song. Undefined: no such song; null: no lyrics. */
async function askOf(songId: number): Promise<SongAsk | null | undefined> {
  const song = await getDatabase().getFirstAsync<{ lrclib_id: number; lrc: string | null }>('SELECT lrclib_id, lrc FROM songs WHERE id = ?', songId);
  if (!song) return undefined;
  if (!song.lrc) return null;
  try {
    const { texts } = rawSongLines(song.lrc);
    const source = `lrclib:${song.lrclib_id}`;
    return texts.length > 0 ? { source, song: songKey(source, texts) } : null;
  } catch {
    return null;
  }
}

/** Whether the song has lyrics to ask about. */
export const canAskSong = async (songId: number): Promise<boolean> => !!(await askOf(songId));

/** Asks, or asks again after a problem (at the end of the line then). */
export async function askSong(songId: number, now: Date = new Date()): Promise<AskResult> {
  await ensureSongRequestsTable();
  const ask = await askOf(songId);
  if (!ask) return ask === null ? 'no-lyrics' : 'no-song';
  const open = (await listSongRequests()).filter((r) => !r.problem && r.songId !== songId);
  if (open.length >= MAX_ASKED) return 'full';
  await write(
    `INSERT INTO song_requests (song_id, source, song_key, asked_at, problem) VALUES (?, ?, ?, ?, NULL)
     ON CONFLICT (song_id) DO UPDATE SET source = excluded.source, song_key = excluded.song_key, problem = NULL,
       asked_at = CASE WHEN problem IS NULL THEN asked_at ELSE excluded.asked_at END`,
    songId,
    ask.source,
    ask.song,
    now.toISOString(),
  );
  return 'ok';
}

export async function deleteSongRequest(songId: number): Promise<void> {
  await ensureSongRequestsTable();
  await write('DELETE FROM song_requests WHERE song_id = ?', songId);
}

/** Ends an open request with why. False when nothing open asked for that. */
export async function failSongRequest(source: string, song: string, reason: SongReason): Promise<boolean> {
  await ensureSongRequestsTable();
  const { changes } = await write('UPDATE song_requests SET problem = ? WHERE source = ? AND song_key = ? AND problem IS NULL', reason, source, song);
  return changes > 0;
}

/**
 * Every request, in the order asked. Dropped: one whose song is gone or has other lyrics now, or has a human translation
 * by now (the PC is asked only when there is no other).
 */
export async function listSongRequests(): Promise<SongRequest[]> {
  await ensureSongRequestsTable();
  const rows = await getDatabase().getAllAsync<{ song_id: number; source: string; song_key: string; asked_at: string; problem: string | null }>(
    'SELECT song_id, source, song_key, asked_at, problem FROM song_requests ORDER BY asked_at, song_id',
  );
  const out: SongRequest[] = [];
  for (const row of rows) {
    const now = await askOf(row.song_id);
    if (now?.song !== row.song_key || now.source !== row.source || isHumanTranslation(await getSongTranslation(row.song_id))) {
      await deleteSongRequest(row.song_id);
      continue;
    }
    out.push({ songId: row.song_id, source: row.source, song: row.song_key, askedAt: row.asked_at, problem: row.problem as SongReason | null });
  }
  return out;
}

/** The song an open request for this is about. */
export async function findSongRequest(source: string, song: string): Promise<number | null> {
  const found = (await listSongRequests()).find((r) => !r.problem && r.source === source && r.song === song);
  return found ? found.songId : null;
}
