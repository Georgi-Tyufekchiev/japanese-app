/**
 * The folders the local player opened, kept so the next visit can open the same one with a click (docs/pc-sources.md
 * V3). A folder handle (File System Access) survives in IndexedDB; the browser asks for permission again each session,
 * which only a click can answer, so nothing here reads a folder without being called from one.
 */

interface PermissionMethods {
  queryPermission(descriptor: { mode: 'read' }): Promise<PermissionState>;
  requestPermission(descriptor: { mode: 'read' }): Promise<PermissionState>;
}
export type FolderHandle = FileSystemDirectoryHandle & PermissionMethods;

export interface RememberedFolder {
  id?: number;
  name: string;
  handle: FolderHandle;
  /** The file played last in it. */
  last: string | null;
  at: number;
}

const DB_NAME = 'onigi-reader-player';
const STORE = 'folders';
const MAX_FOLDERS = 6;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** The remembered folders, the latest first. Empty when storage is unavailable. */
export async function recentFolders(): Promise<RememberedFolder[]> {
  try {
    const db = await openDb();
    const all = (await done(db.transaction(STORE).objectStore(STORE).getAll())) as RememberedFolder[];
    db.close();
    return all.sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}

/** Remembers a folder and the file played in it (the same folder again moves to the front). */
export async function rememberFolder(handle: FolderHandle, last: string | null): Promise<void> {
  try {
    const existing = await recentFolders();
    let id: number | undefined;
    for (const folder of existing) {
      if (await folder.handle.isSameEntry(handle)) id = folder.id;
    }
    const db = await openDb();
    const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
    await done(store.put({ ...(id !== undefined ? { id } : {}), name: handle.name, handle, last, at: Date.now() }));
    // The oldest go past the limit.
    for (const old of existing.filter((f) => f.id !== id).sort((a, b) => b.at - a.at).slice(MAX_FOLDERS - 1)) {
      if (old.id !== undefined) await done(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(old.id));
    }
    db.close();
  } catch {
    // Not remembered; the folder still works this time.
  }
}

/** Chrome's folder chooser; null when the learner cancels or the browser has none. */
export async function pickFolder(): Promise<FolderHandle | null> {
  const picker = (window as unknown as { showDirectoryPicker?: (options: { mode: 'read' }) => Promise<FolderHandle> }).showDirectoryPicker;
  if (!picker) return null;
  try {
    return await picker.call(window, { mode: 'read' });
  } catch {
    return null;
  }
}

/** Whether the folder can be read now: asks the learner when it was remembered from an earlier visit (needs a click). */
export async function ensureAccess(handle: FolderHandle): Promise<boolean> {
  try {
    if ((await handle.queryPermission({ mode: 'read' })) === 'granted') return true;
    return (await handle.requestPermission({ mode: 'read' })) === 'granted';
  } catch {
    return false;
  }
}

/** The names of the files directly in the folder. */
export async function listFolder(handle: FolderHandle): Promise<string[]> {
  const names: string[] = [];
  const entries = (handle as unknown as { values(): AsyncIterable<FileSystemHandle> }).values();
  for await (const entry of entries) if (entry.kind === 'file') names.push(entry.name);
  return names;
}

export async function readFolderFile(handle: FolderHandle, name: string): Promise<File> {
  return (await handle.getFileHandle(name)).getFile();
}
