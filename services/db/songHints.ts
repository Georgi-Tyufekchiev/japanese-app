import { hintsFit, isHintEnglish, songKey, type HintFile } from '@/utils/songHints';
import { rawSongLines } from '@/utils/songLines';

import { getDatabase } from './connection';
import { runInTransactionAsync } from './transaction';

/**
 * The PC's AI English of a song's lines (docs/songs.md 16): one row per song, made on demand like `song_translations`.
 * Device-local, never in a backup or a sync. Display only, always with ✦: it is not a translation source, so nothing that
 * reads `song_translations` (quizzes, phrase grouping, widgets, saved lines) ever sees it. `deleteSong` deletes it.
 */

export async function ensureSongHintsTable(): Promise<void> {
  await getDatabase().execAsync(
    `CREATE TABLE IF NOT EXISTS song_hints (
       song_id     INTEGER PRIMARY KEY,
       source      TEXT NOT NULL,
       song_key    TEXT NOT NULL,
       model       TEXT NOT NULL,
       digest      TEXT NOT NULL,
       rows_json   TEXT NOT NULL,
       imported_at TEXT NOT NULL
     )`,
  );
}

export interface SongHints {
  songId: number;
  /** The model that wrote the English, as the file names it. */
  model: string;
  /** Song line index (`SongLine.i`) to its English. */
  lines: Record<number, string>;
  count: number;
  importedAt: string;
}

export type HintsCheck = { status: 'ok'; lines: number } | { status: 'no-song' | 'no-fit' };

interface Row {
  source: string;
  song_key: string;
  model: string;
  rows_json: string;
  imported_at: string;
}

/** The song's lyrics as a file numbers them; null when there are none to read. Undefined: no such song. */
async function lyricsOf(songId: number): Promise<ReturnType<typeof rawSongLines> | null | undefined> {
  // Read here rather than through `songs.ts`, which deletes these rows.
  const song = await getDatabase().getFirstAsync<{ lrc: string | null }>('SELECT lrc FROM songs WHERE id = ?', songId);
  if (!song) return undefined;
  if (!song.lrc) return null;
  try {
    return rawSongLines(song.lrc);
  } catch {
    return null;
  }
}

/** Whether the file fits the song, and how many of its lines would show English. Writes nothing. */
export async function checkSongHints(songId: number, file: HintFile): Promise<HintsCheck> {
  const lyrics = await lyricsOf(songId);
  if (lyrics === undefined) return { status: 'no-song' };
  if (!lyrics || !hintsFit(file, lyrics.texts)) return { status: 'no-fit' };
  const lines = file.pack.rows.filter((r) => lyrics.kept.has(r.index)).length;
  return lines > 0 ? { status: 'ok', lines } : { status: 'no-fit' };
}

/** Stores the file's English for the song, replacing an earlier one; a file that does not fit changes nothing. */
export async function importSongHints(songId: number, file: HintFile, now: Date = new Date()): Promise<HintsCheck> {
  await ensureSongHintsTable();
  const checked = await checkSongHints(songId, file);
  if (checked.status !== 'ok') return checked;
  await runInTransactionAsync(getDatabase(), (txn) =>
    txn.runAsync(
      'INSERT OR REPLACE INTO song_hints (song_id, source, song_key, model, digest, rows_json, imported_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      songId,
      file.source,
      file.pack.song,
      file.profile.model,
      file.digest,
      JSON.stringify(file.pack.rows.map((r) => [r.index, r.english])),
      now.toISOString(),
    ),
  );
  return checked;
}

function parseRows(json: string): [number, unknown][] | null {
  try {
    const value: unknown = JSON.parse(json);
    const isRow = (r: unknown): r is [number, unknown] => Array.isArray(r) && r.length === 2 && Number.isInteger(r[0]);
    return Array.isArray(value) && value.every(isRow) ? value : null;
  } catch {
    return null;
  }
}

/** The song's PC English; null for none, and when the lyrics are no longer the ones it was made for. */
export async function getSongHints(songId: number): Promise<SongHints | null> {
  await ensureSongHintsTable();
  const row = await getDatabase().getFirstAsync<Row>('SELECT source, song_key, model, rows_json, imported_at FROM song_hints WHERE song_id = ?', songId);
  if (!row) return null;
  const lyrics = await lyricsOf(songId);
  const rows = parseRows(row.rows_json);
  if (!lyrics || !rows || songKey(row.source, lyrics.texts) !== row.song_key) return null;
  const lines: Record<number, string> = {};
  for (const [index, english] of rows) {
    const i = lyrics.kept.get(index);
    if (i !== undefined && isHintEnglish(english)) lines[i] = english;
  }
  const count = Object.keys(lines).length;
  return count > 0 ? { songId, model: row.model, lines, count, importedAt: row.imported_at } : null;
}

export async function deleteSongHints(songId: number): Promise<void> {
  await ensureSongHintsTable();
  await runInTransactionAsync(getDatabase(), (txn) => txn.runAsync('DELETE FROM song_hints WHERE song_id = ?', songId));
}

/** The ids of the songs whose PC English shows. */
export async function songsWithHints(): Promise<Set<number>> {
  await ensureSongHintsTable();
  const rows = await getDatabase().getAllAsync<{ song_id: number }>('SELECT song_id FROM song_hints');
  const found = await Promise.all(rows.map((r) => getSongHints(r.song_id)));
  return new Set(found.flatMap((h) => (h ? [h.songId] : [])));
}
