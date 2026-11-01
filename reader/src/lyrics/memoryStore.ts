import { browser } from 'wxt/browser';

import { patchMemory, readEntries, readSongMemory, type MemoryPatch, type SongMemory } from './memory';

const KEY = 'onigi-reader:song-memory';

/** Writes go one after another, so two quick changes (an offset and a fix) never overwrite each other. */
let queue: Promise<unknown> = Promise.resolve();

async function load() {
  try {
    return readEntries((await browser.storage.local.get(KEY))[KEY]);
  } catch {
    return [];
  }
}

export async function getSongMemory(key: string): Promise<SongMemory> {
  const entry = (await load()).find(([k]) => k === key);
  return readSongMemory(entry?.[1]);
}

export function setSongMemory(key: string, patch: MemoryPatch): Promise<void> {
  queue = queue.then(async () => {
    try {
      await browser.storage.local.set({ [KEY]: patchMemory(await load(), key, patch) });
    } catch {
      // Storage full or unavailable: the song just isn't remembered.
    }
  });
  return queue.then(() => undefined);
}
