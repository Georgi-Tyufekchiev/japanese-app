import { browser } from 'wxt/browser';

import { createMemoryStore } from '../lyrics/memoryStore';
import { FILE_MEMORY_MAX, FILE_TEXT_MAX, readFileMemory, textKey } from './fileMemory';

/** The file texts of entries that left the list go with them. */
const forgetTexts = async (keys: string[]) => {
  try {
    await browser.storage.local.remove(keys.map(textKey));
  } catch {
    // Storage unavailable: the texts stay until the next time.
  }
};

const store = createMemoryStore('onigi-reader:file-memory', readFileMemory, FILE_MEMORY_MAX, forgetTexts);

export const getFileMemory = store.get;
export const setFileMemory = store.set;

/** The file the learner gave for an episode, kept so the video opens ready; its timing is set apart. */
export async function saveFile(key: string, name: string, text: string, offsetMs: number): Promise<void> {
  let hasText = false;
  if (text.length <= FILE_TEXT_MAX) {
    try {
      // The text first: the list never says a file is there before it is.
      await browser.storage.local.set({ [textKey(key)]: text });
      hasText = true;
    } catch {
      // Storage full: the timing is still remembered.
    }
  }
  await setFileMemory(key, { offsetMs, name: hasText ? name : null, hasText: hasText ? true : null });
}

/** The episode's remembered file text, or null. */
export async function getFileText(key: string): Promise<string | null> {
  try {
    const stored = (await browser.storage.local.get(textKey(key)))[textKey(key)];
    return typeof stored === 'string' && stored.trim() !== '' && stored.length <= FILE_TEXT_MAX ? stored : null;
  } catch {
    return null;
  }
}

/** The episode's file is no longer wanted (its timing stays). */
export async function forgetFile(key: string): Promise<void> {
  await setFileMemory(key, { name: null, hasText: null });
  await forgetTexts([key]);
}
