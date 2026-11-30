import type { SentenceBreakdown } from '@/services/db/breakdown';

/**
 * Broken-down lines kept in the extension's own IndexedDB (docs/pc-reader.md 6.5), so reopening a video is instant.
 * Keyed by the build (a new dictionary or breakdown code starts afresh) and a hash of the lines themselves; it lives in
 * the offscreen document, never in a website's storage. The oldest entries go past MAX_ENTRIES.
 */
const DB = 'onigi-reader-cache';
const STORE = 'breakdowns';
const MAX_ENTRIES = 400;

interface Entry {
  key: string;
  build: string;
  usedAt: number;
  value: SentenceBreakdown[];
}

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: 'key' });
      store.createIndex('usedAt', 'usedAt');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  // A failed open is not kept: the next call tries again.
  opening.catch(() => {
    opening = null;
  });
  return opening;
}

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function keyFor(lines: readonly string[]): Promise<string> {
  const bytes = new TextEncoder().encode(lines.join('\n'));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return `${__BUILD_ID__}:${Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** The lines' breakdown from the cache, or from `compute` (then kept). A cache that fails only costs the time. */
export async function cachedBreakdown(lines: readonly string[], compute: () => Promise<SentenceBreakdown[]>): Promise<SentenceBreakdown[]> {
  let key: string | null = null;
  try {
    key = await keyFor(lines);
    const db = await open();
    const hit = await done<Entry | undefined>(db.transaction(STORE).objectStore(STORE).get(key));
    if (hit && hit.build === __BUILD_ID__) {
      void done(db.transaction(STORE, 'readwrite').objectStore(STORE).put({ ...hit, usedAt: Date.now() })).catch(() => undefined);
      return hit.value;
    }
  } catch {
    // No cache (private mode, storage full): compute.
  }
  const value = await compute();
  if (key) void keep({ key, build: __BUILD_ID__, usedAt: Date.now(), value }).catch(() => undefined);
  return value;
}

async function keep(entry: Entry): Promise<void> {
  const db = await open();
  const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
  await done(store.put(entry));
  const count = await done(store.count());
  if (count <= MAX_ENTRIES) return;
  // The least recently used go first (an earlier build's entries are never used again, so they go soonest).
  const cursor = db.transaction(STORE, 'readwrite').objectStore(STORE).index('usedAt').openCursor();
  let toDrop = count - MAX_ENTRIES;
  await new Promise<void>((resolve) => {
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c || toDrop <= 0) return resolve();
      c.delete();
      toDrop -= 1;
      c.continue();
    };
    cursor.onerror = () => resolve();
  });
}
