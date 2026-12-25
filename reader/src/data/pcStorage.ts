/**
 * Everything Onigi Reader keeps on this PC outside user.db, and whether the PC file carries it (docs/pc-reader.md
 * 6.2). One list, so a new key can't silently miss the file: `__tests__/pcStorage.test.ts` scans the source for storage
 * key literals and fails on any that is not here. Data only; the readers and merge rules are in `pcFile.ts`.
 *
 *  - history: what the learner has done; in the file, merged in without taking anything away
 *  - preference: a choice the learner made; in the file, filled in only where this PC has none
 *  - recording: audio kept for the learner's own saved lines (`clips/` in the extension's file system); copied to the
 *    backup folder, never in the PC file, the KanjiApp backup, the link or a sync
 *  - cache, transient: made again, or only for this visit; never in the file
 *  - secret: never in the file, never in a backup (pc-reader.md 10.5); none exists yet (the Jimaku key, V4, will be one)
 */
/** `opfs`: a directory in the extension's Origin Private File System (the clips). */
export type StorageArea = 'chrome' | 'page' | 'indexeddb' | 'opfs';
export type StorageKind = 'history' | 'preference' | 'recording' | 'cache' | 'transient' | 'secret';

export interface StoredKey {
  /** The key, or its start when `prefix` is set (the rest names what it is about). */
  key: string;
  /** `chrome`: `chrome.storage.local`. `page`: the Study page's localStorage / sessionStorage. */
  area: StorageArea;
  kind: StorageKind;
  prefix?: true;
  note: string;
}

const chrome = (key: string, kind: StorageKind, note: string, prefix?: true): StoredKey => ({ key, area: 'chrome', kind, note, ...(prefix ? { prefix } : {}) });
const page = (key: string, kind: StorageKind, note: string): StoredKey => ({ key, area: 'page', kind, note });
const opfs = (key: string, kind: StorageKind, note: string): StoredKey => ({ key, area: 'opfs', kind, note });
const idb = (key: string, note: string, kind: StorageKind = 'transient'): StoredKey => ({ key, area: 'indexeddb', kind, note });

export const PC_STORAGE: readonly StoredKey[] = [
  // History
  chrome('stats', 'history', 'one known-words snapshot per day'),
  chrome('watchLog', 'history', 'seconds watched per video and day, and each video’s comprehension'),
  chrome('onigi-reader:lookups', 'history', 'word popups opened, per word'),
  chrome('onigi-reader:wordTally', 'history', 'words met in videos and songs, per source'),
  chrome('onigi-reader:grammarTally', 'history', 'grammar met in videos and songs, per source, and refreshers opened'),
  chrome('onigi-reader:song-memory', 'history', 'a song’s timing, search fix and dropped .lrc'),
  chrome('onigi-reader:file-memory', 'history', 'a subtitle file’s timing and name, per episode and show'),
  chrome('onigi-reader:file-text:', 'history', 'the subtitle file’s text, kept while its entry in file-memory is', true),
  chrome('onigi-reader:text-recent', 'history', 'the text reader’s recent texts'),

  // Preferences
  chrome('daily', 'preference', 'Daily levels and Relaxed'),
  chrome('onigi-reader:ai', 'preference', 'the local AI: on or off, model, threads'),
  chrome('link', 'preference', 'the link with KanjiApp: on or off, the phone’s address'),
  chrome('onigi-reader:enabled', 'preference', 'the overlay on or off'),
  chrome('onigi-reader:english', 'preference', 'the English line on or off'),
  chrome('onigi-reader:furigana', 'preference', 'the furigana mode'),
  chrome('onigi-reader:panel', 'preference', 'the transcript panel open or closed'),
  chrome('onigi-reader:songs-panel', 'preference', 'the lyrics panel open or closed'),
  chrome('onigi-reader:lyrics-on-video', 'preference', 'the line being sung over a YouTube video, on or off'),
  chrome('onigi-reader:clips', 'preference', 'the sound of lines recorded while a video plays, on or off'),
  chrome('onigi-reader:clip-speed', 'preference', 'the speed a line’s clip plays at: 1, 0.75 or 0.5'),
  chrome('onigi-reader:panel-width', 'preference', 'the transcript and lyrics panels’ width, a share of the window (20% to 50%)'),
  chrome('onigi-reader:save:', 'preference', 'what was ticked last time in Save to, per show (lists by name: their ids differ per device)', true),
  page('onigi-reader:theme', 'preference', 'light or dark'),
  page('onigi.garden.sound', 'preference', 'the journey’s sound on or off (the key keeps its old name)'),

  // Recordings
  opfs('clips', 'recording', 'one WebM / Opus file per saved line, named by a hash of its key; copied to the backup folder'),

  // Caches and transient state
  chrome('linkStatus', 'transient', 'the link’s state, written every few seconds'),
  chrome('onigi-reader:song-phone', 'transient', 'how far a song the phone asked for is, while it runs'),
  chrome('onigi-reader:lrclib', 'cache', 'lyrics found at LRCLIB'),
  chrome('onigi-reader:unread', 'cache', 'subtitle lines the breakdown could not read, per source, for the list on the Data page'),
  chrome('onigi-reader:ai:', 'cache', 'translations by the local AI, per model and prompt version', true),
  chrome('onigi-reader:ai-reads:', 'cache', 'readings by the local AI', true),
  chrome('onigi-reader:ai-example:', 'cache', 'example sentences by the local AI', true),
  page('onigi-reader:pc-file-loaded', 'transient', 'what a PC file load did, shown once after the page reloads'),
  page('__onigiReaderPointer', 'transient', 'a window property the page script reads, not storage'),
  idb('onigi-reader-cache', 'broken-down lines, made again'),
  idb('onigi-reader-player', 'the local player’s folder handles'),
  idb('onigi-reader-backup', 'the backup folder’s handle (a handle can’t be written to a file)'),
  idb('onigi-reader-song-prep', 'prepared songs: the local AI’s English and hashes of the lines, no lyrics', 'cache'),
];

/** The registry entry for a key in an area: an exact key first, then the longest prefix. */
export function findStoredKey(area: StorageArea, key: string): StoredKey | undefined {
  const inArea = PC_STORAGE.filter((entry) => entry.area === area);
  const exact = inArea.find((entry) => !entry.prefix && entry.key === key);
  if (exact) return exact;
  return inArea.filter((entry) => entry.prefix && key.startsWith(entry.key)).sort((a, b) => b.key.length - a.key.length)[0];
}

/** Whether the PC file carries the key. A secret never does. */
export const inPcFile = (entry: StoredKey): boolean => entry.kind === 'history' || entry.kind === 'preference';
