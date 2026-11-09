/**
 * Everything Onigi Reader keeps on this PC outside user.db, and whether the PC file carries it (docs/pc-reader.md
 * 6.2). One list, so a new key can't silently miss the file: `__tests__/pcStorage.test.ts` scans the source for storage
 * key literals and fails on any that is not here. Data only; the readers and merge rules are in `pcFile.ts`.
 *
 *  - history: what the learner has done; in the file, merged in without taking anything away
 *  - preference: a choice the learner made; in the file, filled in only where this PC has none
 *  - cache, transient: made again, or only for this visit; never in the file
 *  - secret: never in the file, never in a backup (pc-reader.md 10.5); none exists yet (the Jimaku key, V4, will be one)
 */
export type StorageArea = 'chrome' | 'page' | 'indexeddb';
export type StorageKind = 'history' | 'preference' | 'cache' | 'transient' | 'secret';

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
const idb = (key: string, note: string): StoredKey => ({ key, area: 'indexeddb', kind: 'transient', note });

export const PC_STORAGE: readonly StoredKey[] = [
  // History
  chrome('shop', 'history', 'purchases, placements, wear and choices (pc-shop.md 5.1)'),
  chrome('stats', 'history', 'one known-words snapshot per day'),
  chrome('watchLog', 'history', 'seconds watched per video and day, and each video’s comprehension'),
  chrome('onigi-reader:lookups', 'history', 'word popups opened, per word'),
  chrome('onigi-reader:wordTally', 'history', 'words met in videos and songs, per source'),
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
  chrome('onigi-reader:save:', 'preference', 'what was ticked last time in Save to, per show (the lists are not carried: their ids differ per device)', true),
  page('onigi-reader:theme', 'preference', 'light or dark'),
  page('onigi.garden.sound', 'preference', 'the garden’s sound on or off'),
  page('onigi.garden.mode', 'preference', 'the garden as a scroll or a list'),

  // Caches and transient state
  chrome('linkStatus', 'transient', 'the link’s state, written every few seconds'),
  chrome('onigi-reader:lrclib', 'cache', 'lyrics found at LRCLIB'),
  chrome('onigi-reader:ai:', 'cache', 'translations by the local AI, per model and prompt version', true),
  chrome('onigi-reader:ai-reads:', 'cache', 'readings by the local AI', true),
  chrome('onigi-reader:ai-example:', 'cache', 'example sentences by the local AI', true),
  page('onigi-reader:shop-theme', 'cache', 'the shop look, only for the first paint; `shop` is the truth'),
  page('onigi.garden.visit', 'transient', 'the day the garden was last visited'),
  page('onigi.garden.snapshot', 'transient', 'the garden as last seen, to show what grew'),
  page('onigi.garden.camera', 'transient', 'the garden scroll’s position'),
  page('onigi-reader:pc-file-loaded', 'transient', 'what a PC file load did, shown once after the page reloads'),
  page('__onigiReaderPointer', 'transient', 'a window property the page script reads, not storage'),
  idb('onigi-reader-cache', 'broken-down lines, made again'),
  idb('onigi-reader-player', 'the local player’s folder handles'),
  idb('onigi-reader-backup', 'the backup folder’s handle (a handle can’t be written to a file)'),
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
