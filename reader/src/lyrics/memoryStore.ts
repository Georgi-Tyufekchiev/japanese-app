import { browser } from 'wxt/browser';

import { MEMORY_MAX, patchEntries, readEntriesWith, readSongMemory, type MemoryPatch } from './memory';

/**
 * A list of remembered things in `chrome.storage.local`, least recently used first: the songs' (below) and the
 * subtitle files' (`subtitles/fileMemoryStore.ts`).
 */
export function createMemoryStore<T extends object>(storageKey: string, read: (raw: unknown) => T, max: number) {
  /** Writes go one after another, so two quick changes (an offset and a fix) never overwrite each other. */
  let queue: Promise<unknown> = Promise.resolve();

  async function load() {
    try {
      return readEntriesWith((await browser.storage.local.get(storageKey))[storageKey], read, max);
    } catch {
      return [];
    }
  }

  return {
    async get(key: string): Promise<T> {
      const entry = (await load()).find(([k]) => k === key);
      return read(entry?.[1]);
    },
    set(key: string, patch: MemoryPatch<T>): Promise<void> {
      queue = queue.then(async () => {
        try {
          await browser.storage.local.set({ [storageKey]: patchEntries(await load(), key, patch, read, max) });
        } catch {
          // Storage full or unavailable: it just isn't remembered.
        }
      });
      return queue.then(() => undefined);
    },
  };
}

const songs = createMemoryStore('onigi-reader:song-memory', readSongMemory, MEMORY_MAX);

export const getSongMemory = songs.get;
export const setSongMemory = songs.set;
