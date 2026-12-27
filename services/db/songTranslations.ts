import { getDatabase } from './connection';
import { runInTransactionAsync } from './transaction';

/**
 * Line translations of songs (docs/songs.md 14): one row per song, made on demand like `songs`. Device-local, never in
 * a backup or a sync, because the pages can be fetched again (or pasted again). `deleteSong` should call
 * `deleteSongTranslation`.
 */

/** Raised when the aligner changes. An older row with lines missing is looked up again by Find translations (`songsWithGaps`). */
export const ALIGN_VERSION = 4;
/**
 * The oldest aligner whose line numbers can be trusted. A fetched or pasted row from one before it is not shown (it is
 * kept until something replaces it). Apple's lines are made line by line: always right.
 */
const TRUSTED_FROM = 2;
const CURRENT = `(source = 'machine' OR aligned >= ${TRUSTED_FROM})`;

export async function ensureSongTranslationTable(): Promise<void> {
  await getDatabase().execAsync(
    `CREATE TABLE IF NOT EXISTS song_translations (
       song_id    INTEGER PRIMARY KEY,
       source     TEXT NOT NULL,
       url        TEXT,
       title      TEXT,
       lines_json TEXT NOT NULL,
       matched    INTEGER NOT NULL,
       total      INTEGER NOT NULL,
       fetched_at TEXT NOT NULL,
       aligned    INTEGER
     )`,
  );
  const columns = await getDatabase().getAllAsync<{ name: string }>('PRAGMA table_info(song_translations)');
  if (!columns.some((c) => c.name === 'aligned')) {
    try {
      await getDatabase().execAsync('ALTER TABLE song_translations ADD COLUMN aligned INTEGER');
    } catch {
      // another read added it first
    }
  }
}

/** 'machine' is Apple's on-device translation (docs/songs.md 14): marked ✦, never in a quiz or the gap game. */
export type TranslationSource = 'lyricstranslate' | 'ccl' | 'paste' | 'machine';

export interface SongTranslation {
  songId: number;
  source: TranslationSource;
  /** The page the translation came from (null for a paste). */
  url: string | null;
  /** The credit: a translator or the page's title (null when none is known). */
  title: string | null;
  /** Song line index (`SongLine.i`) to its English line. */
  lines: Record<number, string>;
  matched: number;
  total: number;
  fetchedAt: string;
  /** Only with `includeStale`: aligned by an older aligner, so `lines` is empty. */
  stale?: true;
}

export interface NewSongTranslation {
  songId: number;
  source: TranslationSource;
  url?: string | null;
  title?: string | null;
  lines: ReadonlyMap<number, string> | Record<number, string>;
  matched: number;
  total: number;
}

interface Row {
  song_id: number;
  source: string;
  url: string | null;
  title: string | null;
  lines_json: string;
  matched: number;
  total: number;
  fetched_at: string;
  current: number | null;
}

const SOURCES: readonly string[] = ['lyricstranslate', 'ccl', 'paste', 'machine'];

function parseLines(json: string): Record<number, string> {
  try {
    const value: unknown = JSON.parse(json);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
    const lines: Record<number, string> = {};
    for (const [key, text] of Object.entries(value)) if (typeof text === 'string' && Number.isInteger(Number(key))) lines[Number(key)] = text;
    return lines;
  } catch {
    return {};
  }
}

/** Stores the song's translation, replacing an earlier one. */
export async function setSongTranslation(translation: NewSongTranslation, now: Date = new Date()): Promise<void> {
  await ensureSongTranslationTable();
  const entries = translation.lines instanceof Map ? [...translation.lines.entries()] : Object.entries(translation.lines).map(([k, v]) => [Number(k), v] as const);
  const lines: Record<number, string> = {};
  for (const [i, text] of entries) lines[i] = text;
  const db = getDatabase();
  await runInTransactionAsync(db, (txn) =>
    txn.runAsync(
      'INSERT OR REPLACE INTO song_translations (song_id, source, url, title, lines_json, matched, total, fetched_at, aligned) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      translation.songId,
      translation.source,
      translation.url ?? null,
      translation.title ?? null,
      JSON.stringify(lines),
      translation.matched,
      translation.total,
      now.toISOString(),
      ALIGN_VERSION,
    ),
  );
}

/** The song's translation; null for none, and for one that may be misaligned unless `includeStale` asks to know. */
export async function getSongTranslation(songId: number, { includeStale = false }: { includeStale?: boolean } = {}): Promise<SongTranslation | null> {
  await ensureSongTranslationTable();
  const row = await getDatabase().getFirstAsync<Row>(
    `SELECT song_id, source, url, title, lines_json, matched, total, fetched_at, ${CURRENT} AS current FROM song_translations WHERE song_id = ?`,
    songId,
  );
  if (!row || !SOURCES.includes(row.source)) return null;
  const stale = !row.current;
  if (stale && !includeStale) return null;
  return {
    songId: row.song_id,
    source: row.source as TranslationSource,
    url: row.url,
    title: row.title,
    lines: stale ? {} : parseLines(row.lines_json),
    matched: row.matched,
    total: row.total,
    fetchedAt: row.fetched_at,
    ...(stale ? { stale: true as const } : {}),
  };
}

export async function deleteSongTranslation(songId: number): Promise<void> {
  await ensureSongTranslationTable();
  await runInTransactionAsync(getDatabase(), (txn) => txn.runAsync('DELETE FROM song_translations WHERE song_id = ?', songId));
}

/** The ids of the songs that have a translation. */
export async function songsWithTranslation(): Promise<Set<number>> {
  await ensureSongTranslationTable();
  const rows = await getDatabase().getAllAsync<{ song_id: number }>(`SELECT song_id FROM song_translations WHERE ${CURRENT}`);
  return new Set(rows.map((r) => r.song_id));
}

/** The songs whose fetched translation misses lines that a newer aligner may fit (a paste cannot be fetched again). */
export async function songsWithGaps(): Promise<Set<number>> {
  await ensureSongTranslationTable();
  const rows = await getDatabase().getAllAsync<{ song_id: number }>(
    `SELECT song_id FROM song_translations WHERE source IN ('lyricstranslate', 'ccl') AND aligned < ${ALIGN_VERSION} AND matched < total`,
  );
  return new Set(rows.map((r) => r.song_id));
}

/** The ids of the songs whose translation is a machine one (a human one found later replaces it). */
export async function songsWithMachineTranslation(): Promise<Set<number>> {
  await ensureSongTranslationTable();
  const rows = await getDatabase().getAllAsync<{ song_id: number }>("SELECT song_id FROM song_translations WHERE source = 'machine'");
  return new Set(rows.map((r) => r.song_id));
}
