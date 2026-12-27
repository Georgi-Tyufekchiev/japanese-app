import { readMarks, type OffsetMark } from '@/utils/songTiming';
import { cleanArtistName, correctedNames } from '@/utils/songStarter';

import { getDatabase } from './connection';
import { addMyWordsIn, removeMyWord } from './myWords';
import { createCustomListIn, getCustomList, addWordsToListIn, setWordInList } from './queries';
import { deleteSavedLine, getMinedLineKeys, saveLine, saveLineIn } from './savedLines';
import { ensureExplainTables } from './explanations';
import { ensureSongHintsTable } from './songHints';
import { ensureSongRequestsTable } from './songRequests';
import { ensureSongTranslationTable } from './songTranslations';
import { runInTransactionAsync } from './transaction';
import { fnv1a } from '@/utils/savedLines';

/**
 * Songs (docs/songs.md 11): the songs the learner added for lyric reels, in two tables made on demand like
 * `device_state` (not a migration): device-local, never in a backup or a sync, because the lyrics can be fetched again.
 * What the learner saves from a song is theirs and lives in the app's own tables (My words, a list, saved lines).
 */
export async function ensureSongTables(): Promise<void> {
  await getDatabase().execAsync(
    `CREATE TABLE IF NOT EXISTS songs (
       id           INTEGER PRIMARY KEY AUTOINCREMENT,
       lrclib_id    INTEGER NOT NULL,
       artist       TEXT NOT NULL,
       title        TEXT NOT NULL,
       duration_sec INTEGER NOT NULL DEFAULT 0,
       synced       INTEGER NOT NULL DEFAULT 0,
       lrc          TEXT,
       lines_json   TEXT,
       dict_version TEXT,
       video_id     TEXT,
       offset_ms    INTEGER,
       list_id      INTEGER,
       added_at     TEXT NOT NULL
     );
     CREATE TABLE IF NOT EXISTS song_meets (word_id INTEGER PRIMARY KEY, n INTEGER NOT NULL);
     CREATE TABLE IF NOT EXISTS song_best (
       song_id INTEGER NOT NULL,
       level   TEXT NOT NULL,
       mode    TEXT NOT NULL,
       score   INTEGER NOT NULL,
       rank    TEXT NOT NULL,
       at      TEXT NOT NULL,
       PRIMARY KEY (song_id, level, mode)
     );
     CREATE TABLE IF NOT EXISTS reel_group_seen (group_key TEXT PRIMARY KEY, shown_at INTEGER NOT NULL);
     CREATE TABLE IF NOT EXISTS reel_word_quiz (word_id INTEGER PRIMARY KEY, result TEXT NOT NULL, at INTEGER NOT NULL);
     CREATE TABLE IF NOT EXISTS reel_recent (id INTEGER PRIMARY KEY CHECK (id = 1), keys_json TEXT NOT NULL);`,
  );
  const columns = await getDatabase().getAllAsync<{ name: string }>('PRAGMA table_info(songs)');
  if (!columns.some((c) => c.name === 'offset_marks')) {
    try {
      await getDatabase().execAsync('ALTER TABLE songs ADD COLUMN offset_marks TEXT');
    } catch {
      // another read added it first
    }
  }
}

interface SongRow {
  id: number;
  lrclib_id: number;
  artist: string;
  title: string;
  duration_sec: number;
  synced: number;
  lrc: string | null;
  lines_json: string | null;
  dict_version: string | null;
  video_id: string | null;
  offset_ms: number | null;
  offset_marks: string | null;
  list_id: number | null;
  added_at: string;
}

export interface Song {
  id: number;
  lrclibId: number;
  artist: string;
  title: string;
  durationSec: number;
  synced: boolean;
  /** The LRC text as LRCLIB gave it. */
  lrc: string | null;
  /** The song's lines broken down (`setSongLines`), tied to `dictVersion`. */
  linesJson: string | null;
  dictVersion: string | null;
  /** The YouTube video id, or null for "No video". */
  videoId: string | null;
  /** What the learner set with Timing (0 is a real choice); null: never set, so the video's length may suggest one. */
  offsetMs: number | null;
  /** From which lines on Timing set another shift (`utils/songTiming.ts`); empty for most songs. */
  offsetMarks: OffsetMark[];
  /** The list "Artist · Title" saved words go to; null until the first save. */
  listId: number | null;
  addedAt: string;
}

export interface NewSong {
  lrclibId: number;
  artist: string;
  title: string;
  durationSec?: number;
  synced: boolean;
  lrc: string | null;
  videoId?: string | null;
}

const COLUMNS = 'id, lrclib_id, artist, title, duration_sec, synced, lrc, lines_json, dict_version, video_id, offset_ms, offset_marks, list_id, added_at';

const toSong = (r: SongRow): Song => ({
  id: r.id,
  lrclibId: r.lrclib_id,
  artist: r.artist,
  title: r.title,
  durationSec: r.duration_sec,
  synced: r.synced === 1,
  lrc: r.lrc,
  linesJson: r.lines_json,
  dictVersion: r.dict_version,
  videoId: r.video_id,
  offsetMs: r.offset_ms,
  offsetMarks: readMarks(r.offset_marks),
  listId: r.list_id,
  addedAt: r.added_at,
});

/** The song's list name, "Artist · Title" (just the title when LRCLIB gave no artist). */
export const songListName = (song: Pick<Song, 'artist' | 'title'>): string =>
  [song.artist.trim(), song.title.trim()].filter(Boolean).join(' · ');

/**
 * A write that waits its turn: a bare statement run while a sync or a restore is open would go with its rollback.
 * Never call one of these from inside a transaction: it would wait for itself.
 */
const write = (sql: string, ...params: (string | number | null)[]) => runInTransactionAsync(getDatabase(), (txn) => txn.runAsync(sql, ...params));

/** Adds a song and returns its id; a song LRCLIB already gave once is the same song (its id is returned, nothing changes). */
export async function addSong(song: NewSong, now: Date = new Date()): Promise<number> {
  await ensureSongTables();
  return runInTransactionAsync(getDatabase(), async (txn) => {
    const existing = await txn.getFirstAsync<{ id: number }>('SELECT id FROM songs WHERE lrclib_id = ?', song.lrclibId);
    if (existing) return existing.id;
    const { lastInsertRowId } = await txn.runAsync(
      'INSERT INTO songs (lrclib_id, artist, title, duration_sec, synced, lrc, video_id, added_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      song.lrclibId,
      cleanArtistName(song.artist),
      song.title.trim(),
      song.durationSec ?? 0,
      song.synced ? 1 : 0,
      song.lrc,
      song.videoId ?? null,
      now.toISOString(),
    );
    return lastInsertRowId;
  });
}

/** Gives a song the artist and title the starter list uses (LRCLIB's artist may read "Twice (25)"). */
export async function setSongNames(id: number, artist: string, title: string): Promise<void> {
  await ensureSongTables();
  await write('UPDATE songs SET artist = ?, title = ? WHERE id = ?', cleanArtistName(artist), title.trim(), id);
}

/**
 * Writes the starter list's artist and title to every stored song whose LRCLIB id it knows, and takes LRCLIB's " (NN)"
 * off the artist of the others. Returns how many songs changed (one cheap read, an update per change).
 */
export async function correctSongNames(names: ReadonlyMap<number, { artist: string; title: string }>): Promise<number> {
  await ensureSongTables();
  return runInTransactionAsync(getDatabase(), async (txn) => {
    const rows = await txn.getAllAsync<{ id: number; lrclib_id: number; artist: string; title: string }>('SELECT id, lrclib_id, artist, title FROM songs');
    let changed = 0;
    for (const row of rows) {
      const next = correctedNames(row, names.get(row.lrclib_id));
      if (!next) continue;
      await txn.runAsync('UPDATE songs SET artist = ?, title = ? WHERE id = ?', next.artist, next.title, row.id);
      changed += 1;
    }
    return changed;
  });
}

/** The songs, newest first. */
export async function listSongs(): Promise<Song[]> {
  await ensureSongTables();
  const rows = await getDatabase().getAllAsync<SongRow>(`SELECT ${COLUMNS} FROM songs ORDER BY added_at DESC, id DESC`);
  return rows.map(toSong);
}

export async function getSong(id: number): Promise<Song | null> {
  await ensureSongTables();
  const row = await getDatabase().getFirstAsync<SongRow>(`SELECT ${COLUMNS} FROM songs WHERE id = ?`, id);
  return row ? toSong(row) : null;
}

/** The video behind the song, or null for no video. Another video has its own cuts, so the marks of the old one go. */
export async function setSongVideo(id: number, videoId: string | null): Promise<void> {
  await ensureSongTables();
  await write('UPDATE songs SET offset_marks = CASE WHEN video_id IS ? THEN offset_marks END, video_id = ? WHERE id = ?', videoId, videoId, id);
}

/** Songs with the video `from` (null: the song `lrclibId` without one) get `to`; the timing set for the old one goes. */
export async function replaceSongVideos(changes: readonly { lrclibId: number | null; from: string | null; to: string }[]): Promise<void> {
  await ensureSongTables();
  await runInTransactionAsync(getDatabase(), async (txn) => {
    for (const { lrclibId, from, to } of changes) {
      if (from) await txn.runAsync('UPDATE songs SET video_id = ?, offset_ms = NULL, offset_marks = NULL WHERE video_id = ?', to, from);
      else if (lrclibId !== null) await txn.runAsync('UPDATE songs SET video_id = ? WHERE lrclib_id = ? AND video_id IS NULL', to, lrclibId);
    }
  });
}

/** How far the lyrics are shifted against the video (the Timing button), in milliseconds; null puts it back to unset. */
export async function setSongOffset(id: number, offsetMs: number | null): Promise<void> {
  await ensureSongTables();
  await write('UPDATE songs SET offset_ms = ? WHERE id = ?', offsetMs === null ? null : Math.round(offsetMs), id);
}

/** From which lines on the lyrics are shifted otherwise ("From this line" in Timing). */
export async function setSongOffsetMarks(id: number, marks: readonly OffsetMark[]): Promise<void> {
  await ensureSongTables();
  await write('UPDATE songs SET offset_marks = ? WHERE id = ?', marks.length > 0 ? JSON.stringify(marks) : null, id);
}

/** Lyrics that were not timed get their times; the lines are made again from them. */
export async function setSongTimed(id: number, lrc: string): Promise<void> {
  await ensureSongTables();
  await write('UPDATE songs SET lrc = ?, synced = 1, lines_json = NULL WHERE id = ?', lrc, id);
}

/** The broken-down lines, with the dictionary version they were made with (redone when `dict.db` changes). */
export async function setSongLines(id: number, linesJson: string, dictVersion: string): Promise<void> {
  await ensureSongTables();
  await write('UPDATE songs SET lines_json = ?, dict_version = ? WHERE id = ?', linesJson, dictVersion, id);
}

/**
 * Deletes the song, its translation, its best scores and the times its line groups were shown (their keys start with `<id>:`). Its list
 * and the lines saved from it stay: they are the learner's. The meets (`song_meets`) and the quiz results
 * (`reel_word_quiz`) are per word, not per song, so they stay too.
 */
export async function deleteSong(id: number): Promise<void> {
  await ensureSongTables();
  await ensureSongTranslationTable();
  await ensureSongHintsTable();
  await ensureSongRequestsTable();
  await ensureExplainTables();
  await runInTransactionAsync(getDatabase(), async (txn) => {
    await txn.runAsync('DELETE FROM songs WHERE id = ?', id);
    await txn.runAsync('DELETE FROM song_best WHERE song_id = ?', id);
    await txn.runAsync('DELETE FROM song_translations WHERE song_id = ?', id);
    await txn.runAsync('DELETE FROM song_hints WHERE song_id = ?', id);
    await txn.runAsync('DELETE FROM song_requests WHERE song_id = ?', id);
    await txn.runAsync('DELETE FROM explain_queue WHERE song_id = ?', id);
    const prefix = `${id}:`;
    await txn.runAsync('DELETE FROM reel_group_seen WHERE substr(group_key, 1, ?) = ?', prefix.length, prefix);
  });
}

// ---- what the reels remember (docs/songs.md 13.1; pure rules in utils/reelsMemory.ts) ----

/** Marks line groups as shown at `now` (ms): `<song id>:<first line index>` keys. */
export async function markGroupsSeen(keys: readonly string[], now: number): Promise<void> {
  await ensureSongTables();
  const unique = [...new Set(keys)];
  if (unique.length === 0) return;
  await runInTransactionAsync(getDatabase(), async (txn) => {
    for (const key of unique) {
      await txn.runAsync(
        'INSERT INTO reel_group_seen (group_key, shown_at) VALUES (?, ?) ON CONFLICT (group_key) DO UPDATE SET shown_at = excluded.shown_at',
        key,
        Math.round(now),
      );
    }
  });
}

/** When each group was last shown (ms); a group never shown is absent. */
export async function getGroupSeen(): Promise<Map<string, number>> {
  await ensureSongTables();
  const rows = await getDatabase().getAllAsync<{ group_key: string; shown_at: number }>('SELECT group_key, shown_at FROM reel_group_seen');
  return new Map(rows.map((r) => [r.group_key, r.shown_at]));
}

/** The result of the latest quiz (or Remember test) on a word, at `now` (ms). */
export async function recordWordQuiz(wordId: number, right: boolean, now: number): Promise<void> {
  await ensureSongTables();
  await write(
    'INSERT INTO reel_word_quiz (word_id, result, at) VALUES (?, ?, ?) ON CONFLICT (word_id) DO UPDATE SET result = excluded.result, at = excluded.at',
    wordId,
    right ? 'right' : 'wrong',
    Math.round(now),
  );
}

/** The last quiz result per word; a word never asked is absent. */
export async function getWordQuiz(): Promise<Map<number, { result: 'right' | 'wrong'; at: number }>> {
  await ensureSongTables();
  const rows = await getDatabase().getAllAsync<{ word_id: number; result: string; at: number }>('SELECT word_id, result, at FROM reel_word_quiz');
  return new Map(rows.map((r) => [r.word_id, { result: r.result === 'right' ? ('right' as const) : ('wrong' as const), at: r.at }]));
}

/** The last group keys shown in the session that ended (oldest first), for the next session's start. */
export async function setRecentKeys(keys: readonly string[]): Promise<void> {
  await ensureSongTables();
  await write(
    'INSERT INTO reel_recent (id, keys_json) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET keys_json = excluded.keys_json',
    JSON.stringify(keys.slice(-20)),
  );
}

/** The keys `setRecentKeys` saved; none when nothing was saved or the value is not a list of text. */
export async function getRecentKeys(): Promise<string[]> {
  await ensureSongTables();
  const row = await getDatabase().getFirstAsync<{ keys_json: string }>('SELECT keys_json FROM reel_recent WHERE id = 1');
  if (!row) return [];
  try {
    const parsed: unknown = JSON.parse(row.keys_json);
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

/** The gap game (docs/songs.md 12): one gap per line, or every gap. */
export type GapLevel = 'one' | 'all';
/**
 * A best is the share of gaps answered right, 0-100. It has a mode key of its own: the rows under the other keys hold
 * point scores of an earlier version.
 */
const BEST_MODE = 'percent';

/** The best share right per song over both levels, for the given songs or all; no best, no entry. */
export async function getBests(songIds?: readonly number[]): Promise<Map<number, number>> {
  await ensureSongTables();
  const bests = new Map<number, number>();
  const rows = songIds
    ? songIds.length === 0
      ? []
      : await getDatabase().getAllAsync<{ song_id: number; best: number }>(
          'SELECT b.song_id, MAX(b.score) AS best FROM json_each(?) j JOIN song_best b ON b.song_id = j.value WHERE b.mode = ? GROUP BY b.song_id',
          JSON.stringify([...new Set(songIds)]),
          BEST_MODE,
        )
    : await getDatabase().getAllAsync<{ song_id: number; best: number }>(
        'SELECT song_id, MAX(score) AS best FROM song_best WHERE mode = ? GROUP BY song_id',
        BEST_MODE,
      );
  for (const row of rows) bests.set(row.song_id, row.best);
  return bests;
}

/** Keeps the percentage when it beats the saved one (or there is none). Returns true for a new best; an equal or lower one changes nothing. */
export async function recordBest(songId: number, level: GapLevel, percent: number, now: Date = new Date()): Promise<boolean> {
  await ensureSongTables();
  if (!(percent > 0)) return false;
  const { changes } = await write(
    `INSERT INTO song_best (song_id, level, mode, score, rank, at) VALUES (?, ?, ?, ?, '', ?)
     ON CONFLICT (song_id, level, mode) DO UPDATE SET score = excluded.score, at = excluded.at
     WHERE excluded.score > song_best.score`,
    songId,
    level,
    BEST_MODE,
    Math.round(percent),
    now.toISOString(),
  );
  return changes > 0;
}

/** How many times a word is shown before it counts as met. */
export const MAX_MEETS = 3;

/** How often each word has been met in reels (1-3); a word never met is absent. */
export async function getMeets(wordIds: readonly number[]): Promise<Map<number, number>> {
  await ensureSongTables();
  const meets = new Map<number, number>();
  if (wordIds.length === 0) return meets;
  const rows = await getDatabase().getAllAsync<{ word_id: number; n: number }>(
    'SELECT m.word_id, m.n FROM json_each(?) j JOIN song_meets m ON m.word_id = j.value',
    JSON.stringify([...new Set(wordIds)]),
  );
  for (const row of rows) meets.set(row.word_id, row.n);
  return meets;
}

/** One more meeting with the word, to at most `MAX_MEETS`. Returns the new count. */
export async function bumpMeet(wordId: number): Promise<number> {
  await ensureSongTables();
  await write(
    `INSERT INTO song_meets (word_id, n) VALUES (?, 1)
     ON CONFLICT (word_id) DO UPDATE SET n = MIN(?, n + 1)`,
    wordId,
    MAX_MEETS,
  );
  const row = await getDatabase().getFirstAsync<{ n: number }>('SELECT n FROM song_meets WHERE word_id = ?', wordId);
  return row?.n ?? 1;
}

export interface SongWordSave {
  songId: number;
  wordId: number;
  /** The lyric line, as shown. */
  lineText: string;
  startMs: number;
  endMs: number;
  /** Where besides My words; the song's list when not given. */
  to?: SaveDestination;
}

/** `song`: My words and the song's list. `mine`: My words only. A number: My words and that list. */
export type SaveDestination = 'song' | 'mine' | number;

/** What one save actually added, so Undo takes back only that. */
export interface SongWordReceipt {
  songId: number;
  wordId: number;
  /** Null when the word went to My words only. */
  listId: number | null;
  addedToMyWords: boolean;
  addedToList: boolean;
  /** The key of the saved line this save created, or null when the same line was already saved. */
  savedLineKey: string | null;
}

/**
 * Save from a song (docs/songs.md 11.5), all in one transaction: the word joins My words and the chosen list (`to`; by
 * default the song's list, made on the first save and made again if the learner deleted it, which is also where a
 * chosen list that no longer exists falls back to), and the line is kept as the word's saved line, linked to the
 * video when the song has one.
 */
export async function saveSongWord(save: SongWordSave, now: Date = new Date()): Promise<SongWordReceipt> {
  await ensureSongTables();
  const db = getDatabase();
  const song = await getSong(save.songId);
  if (!song) throw new Error(`Unknown song ${save.songId}`);
  if (!(await db.getFirstAsync('SELECT id FROM words WHERE id = ?', save.wordId))) throw new Error(`Unknown word ${save.wordId}`);
  return runInTransactionAsync(db, async (txn) => {
    const to = save.to ?? 'song';
    let listId: number | null = typeof to === 'number' && (await getCustomList(to)) ? to : null;
    if (listId === null && to !== 'mine') {
      listId = song.listId !== null && (await getCustomList(song.listId)) ? song.listId : null;
      if (listId === null) {
        listId = await createCustomListIn(txn, songListName(song));
        await txn.runAsync('UPDATE songs SET list_id = ? WHERE id = ?', listId, song.id);
      }
    }
    const addedToMyWords = (await addMyWordsIn(txn, [save.wordId], now)) > 0;
    const addedToList = listId !== null && (await addWordsToListIn(txn, listId, [save.wordId], now)) > 0;
    const line = await saveLineIn(
      txn,
      {
        text: save.lineText,
        translation: '',
        translationBy: null,
        card: null,
        wordId: save.wordId,
        // A bare number would become an Apple Music link (utils/savedLines.ts), so the LRCLIB id is prefixed.
        sourceKind: song.videoId ? 'youtube' : 'song',
        sourceRef: song.videoId ?? `lrclib:${song.lrclibId}`,
        sourceTitle: songListName(song),
        startMs: save.startMs,
        endMs: save.endMs,
      },
      now,
    );
    return {
      songId: song.id,
      wordId: save.wordId,
      listId,
      addedToMyWords,
      addedToList,
      savedLineKey: line.created ? line.key : null,
    };
  });
}

/** Undo of one `saveSongWord`: takes back only what that save added (a word already in My words stays there). */
export async function undoSongWord(receipt: SongWordReceipt): Promise<void> {
  if (receipt.savedLineKey) await deleteSavedLine(receipt.savedLineKey);
  if (receipt.addedToList && receipt.listId !== null) await setWordInList(receipt.listId, receipt.wordId, false);
  if (receipt.addedToMyWords) await removeMyWord(receipt.wordId);
}

/** Where a line of this song is saved from, as in `saveSongWord`. */
const lineSource = (song: Song) => ({
  sourceKind: song.videoId ? ('youtube' as const) : ('song' as const),
  sourceRef: song.videoId ?? `lrclib:${song.lrclibId}`,
});

/** The key of the song's line saved on its own, whenever it was saved and however the timing has moved since; else null. */
export async function getSongLineKey(songId: number, lineText: string): Promise<string | null> {
  const song = await getSong(songId);
  if (!song) return null;
  const { sourceKind, sourceRef } = lineSource(song);
  const ending = `:line:${fnv1a(lineText)}`;
  return (await getMinedLineKeys(sourceKind, sourceRef)).find((key) => key.endsWith(ending)) ?? null;
}

/**
 * A song's line saved on its own, with no word. No English: a song's translation stays on this device (docs/songs.md 13),
 * and Saved lines looks it up itself. `created` is false for a line already saved, which an Undo must leave.
 */
export async function saveSongLine(save: { songId: number; lineText: string; startMs: number; endMs: number }, now: Date = new Date()): Promise<{ key: string; created: boolean }> {
  await ensureSongTables();
  const song = await getSong(save.songId);
  if (!song) throw new Error(`Unknown song ${save.songId}`);
  const saved = await getSongLineKey(save.songId, save.lineText);
  if (saved) return { key: saved, created: false };
  const line = await saveLine(
    { text: save.lineText, translation: '', translationBy: null, card: null, wordId: null, ...lineSource(song), sourceTitle: songListName(song), startMs: save.startMs, endMs: save.endMs },
    now,
  );
  return { key: line.key, created: line.created };
}

export const removeSongLine = (key: string): Promise<void> => deleteSavedLine(key);
