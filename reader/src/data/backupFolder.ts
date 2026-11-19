import { create } from 'zustand';

import { createUserDataSnapshot } from '@/services/db/backup';
import { updateUiSettings } from '@/services/db/settings';
import { localDateString } from '@/services/srs/dates';
import { folderCopiesMissing, folderCopiesToPrune, folderCopyName, type FolderCopyKind } from '@/utils/folderCopies';

import { copyNewClips, FOLDER_CLIPS } from '../clips/clipFolder';
import { openClipDirectory, type ClipDirectory } from '../clips/clipStore';
import { backupFileText } from './backupFiles';
import { done, openDb } from './idb';
import { collectPcFile } from './pcFileStore';

/**
 * The daily copy to a folder (docs/pc-reader.md 6.2): the learner chooses a folder once; each day Study opens, a
 * KanjiApp backup and the PC file are written there, the newest week of each kept. The folder is the one copy that
 * survives removing the extension. Nothing here may throw into studying or block it.
 *
 * Chrome keeps the folder handle (IndexedDB) but asks for permission again after a restart unless the learner chose
 * "Allow on every visit"; only a click can answer, so then Data and Today show a button and no copy is made until it.
 */

// ---------------------------------------------------------------------------
// Writing the copies: the part of a folder handle used, so a test can pass a fake
// ---------------------------------------------------------------------------

export interface CopyFolder {
  values(): AsyncIterable<{ kind: string; name: string }>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<{ createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }> }>;
  removeEntry(name: string): Promise<void>;
}

async function fileNames(dir: CopyFolder): Promise<string[]> {
  const names: string[] = [];
  for await (const entry of dir.values()) if (entry.kind === 'file') names.push(entry.name);
  return names;
}

export interface FolderCopyResult {
  written: string[];
  pruned: string[];
}

/**
 * Writes the copies `day` still lacks and deletes the ones beyond the newest week. `makeTexts` builds only what is
 * asked for, so a day that already has both costs a directory listing. Only files named like a copy are ever deleted.
 */
export async function writeDailyFolderCopy(
  dir: CopyFolder,
  day: string,
  makeTexts: (missing: FolderCopyKind[]) => Promise<Partial<Record<FolderCopyKind, string>>>,
): Promise<FolderCopyResult> {
  const missing = folderCopiesMissing(await fileNames(dir), day);
  const written: string[] = [];
  if (missing.length > 0) {
    const texts = await makeTexts(missing);
    for (const kind of missing) {
      const text = texts[kind];
      if (text === undefined) continue;
      const name = folderCopyName(kind, day);
      // A writable stream replaces the file only when it is closed: a failure half-way leaves no half file.
      const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
      await writable.write(text);
      await writable.close();
      written.push(name);
    }
  }
  const pruned = folderCopiesToPrune(await fileNames(dir));
  for (const name of pruned) await dir.removeEntry(name);
  return { written, pruned };
}

// ---------------------------------------------------------------------------
// The chosen folder
// ---------------------------------------------------------------------------

type Mode = { mode: 'readwrite' };
export type BackupFolderHandle = FileSystemDirectoryHandle & {
  queryPermission(descriptor: Mode): Promise<PermissionState>;
  requestPermission(descriptor: Mode): Promise<PermissionState>;
};

interface Remembered {
  id: 'folder';
  handle: BackupFolderHandle;
  name: string;
  /** When the last copy was written (ISO). */
  lastCopyAt: string | null;
}

const DB_NAME = 'onigi-reader-backup';
const STORE = 'folder';
const MODE: Mode = { mode: 'readwrite' };

const open = () => openDb(DB_NAME, STORE, { keyPath: 'id' });

async function readRemembered(): Promise<Remembered | null> {
  const db = await open();
  try {
    return ((await done(db.transaction(STORE).objectStore(STORE).get('folder'))) as Remembered | undefined) ?? null;
  } finally {
    db.close();
  }
}

async function writeRemembered(value: Remembered | null): Promise<void> {
  const db = await open();
  try {
    const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
    await (value ? done(store.put(value)) : done(store.delete('folder')));
  } finally {
    db.close();
  }
}

export type FolderState =
  | { kind: 'loading' }
  | { kind: 'none' }
  /** Chosen, and writable now. */
  | { kind: 'ready'; name: string; lastCopyAt: string | null }
  /** Chosen, but Chrome wants a click first. */
  | { kind: 'allow'; name: string; lastCopyAt: string | null }
  | { kind: 'problem'; name: string; lastCopyAt: string | null; message: string };

export const useBackupFolder = create<{ state: FolderState; busy: boolean }>(() => ({ state: { kind: 'loading' }, busy: false }));

const set = (state: FolderState) => useBackupFolder.setState({ state });
const setBusy = (busy: boolean) => useBackupFolder.setState({ busy });
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The two files' texts, built only for the kinds asked for. */
async function makeTexts(missing: FolderCopyKind[]): Promise<Partial<Record<FolderCopyKind, string>>> {
  const texts: Partial<Record<FolderCopyKind, string>> = {};
  if (missing.includes('kanjiapp')) {
    const snapshot = await createUserDataSnapshot();
    texts.kanjiapp = backupFileText(snapshot);
    // A backup was made, as when the learner downloads one.
    await updateUiSettings({ lastBackupAt: snapshot.exportedAt });
  }
  if (missing.includes('pc')) texts.pc = await collectPcFile();
  return texts;
}

/** Writes today's copies into the remembered folder (permission already granted) and records when. */
async function copyInto(remembered: Remembered): Promise<void> {
  const result = await writeDailyFolderCopy(remembered.handle as unknown as CopyFolder, localDateString(new Date()), makeTexts);
  // The clips of saved lines ride along (a `clips` folder); a failure here never stops the copies above.
  try {
    const target = await remembered.handle.getDirectoryHandle(FOLDER_CLIPS, { create: true });
    await copyNewClips(await openClipDirectory(), target as unknown as ClipDirectory);
  } catch {
    // No clips yet, or none to copy.
  }
  const lastCopyAt = result.written.length > 0 ? new Date().toISOString() : remembered.lastCopyAt;
  if (lastCopyAt !== remembered.lastCopyAt) await writeRemembered({ ...remembered, lastCopyAt });
  set({ kind: 'ready', name: remembered.name, lastCopyAt });
}

/**
 * At start (after the database is ready): reads the remembered folder, and when Chrome lets it be written, makes today's
 * copies. Otherwise the state says a click is needed. Never throws.
 */
export async function runDailyFolderCopy(): Promise<void> {
  try {
    const remembered = await readRemembered();
    if (!remembered) return set({ kind: 'none' });
    if ((await remembered.handle.queryPermission(MODE)) !== 'granted') {
      return set({ kind: 'allow', name: remembered.name, lastCopyAt: remembered.lastCopyAt });
    }
    await copyInto(remembered);
  } catch (e) {
    const state = useBackupFolder.getState().state;
    set({ kind: 'problem', name: 'name' in state ? state.name : 'the backup folder', lastCopyAt: 'lastCopyAt' in state ? state.lastCopyAt : null, message: messageOf(e) });
  }
}

/** Reads what is chosen without writing anything (for the Data page when the start did not get to it). */
export async function loadBackupFolder(): Promise<void> {
  try {
    const remembered = await readRemembered();
    if (!remembered) return set({ kind: 'none' });
    const granted = (await remembered.handle.queryPermission(MODE)) === 'granted';
    set(granted ? { kind: 'ready', name: remembered.name, lastCopyAt: remembered.lastCopyAt } : { kind: 'allow', name: remembered.name, lastCopyAt: remembered.lastCopyAt });
  } catch {
    set({ kind: 'none' });
  }
}

/** Chrome's folder chooser (needs a click), then today's copies at once. Cancelling changes nothing. */
export async function chooseBackupFolder(): Promise<void> {
  const picker = (window as unknown as { showDirectoryPicker?: (options: Mode) => Promise<BackupFolderHandle> }).showDirectoryPicker;
  if (!picker) return set({ kind: 'problem', name: 'the backup folder', lastCopyAt: null, message: 'This browser cannot choose a folder.' });
  let handle: BackupFolderHandle;
  try {
    handle = await picker.call(window, MODE);
  } catch {
    return; // cancelled
  }
  setBusy(true);
  try {
    const remembered: Remembered = { id: 'folder', handle, name: handle.name, lastCopyAt: null };
    await writeRemembered(remembered);
    await copyInto(remembered);
  } catch (e) {
    set({ kind: 'problem', name: handle.name, lastCopyAt: null, message: messageOf(e) });
  } finally {
    setBusy(false);
  }
}

/** The click that answers Chrome's permission question, then today's copies. */
export async function allowBackupFolder(): Promise<void> {
  setBusy(true);
  try {
    const remembered = await readRemembered();
    if (!remembered) return set({ kind: 'none' });
    if ((await remembered.handle.requestPermission(MODE)) !== 'granted') return;
    await copyInto(remembered);
  } catch (e) {
    const state = useBackupFolder.getState().state;
    set({ kind: 'problem', name: 'name' in state ? state.name : 'the backup folder', lastCopyAt: 'lastCopyAt' in state ? state.lastCopyAt : null, message: messageOf(e) });
  } finally {
    setBusy(false);
  }
}

/** Forgets the folder (its files stay where they are). */
export async function stopBackupFolder(): Promise<void> {
  try {
    await writeRemembered(null);
  } catch {
    // Nothing remembered either way.
  }
  set({ kind: 'none' });
}
