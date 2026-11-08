import { beforeEach, describe, expect, it, vi } from 'vitest';

// A stand-in for the extension's storage: a map with get / set / remove.
const data = new Map<string, unknown>();
vi.mock('wxt/browser', () => ({
  browser: {
    storage: {
      local: {
        get: async (keys: string | string[]) => Object.fromEntries([keys].flat().filter((k) => data.has(k)).map((k) => [k, data.get(k)])),
        set: async (items: Record<string, unknown>) => void Object.entries(items).forEach(([k, v]) => data.set(k, v)),
        remove: async (keys: string | string[]) => void [keys].flat().forEach((k) => data.delete(k)),
      },
    },
  },
}));

import { FILE_MEMORY_MAX, episodeKey, textKey } from '../fileMemory';
import { forgetFile, getFileMemory, getFileText, saveFile, setFileMemory } from '../fileMemoryStore';

const LIST = 'onigi-reader:file-memory';
const TEXT = '1\n00:00:01,000 --> 00:00:02,000\nあ\n';

beforeEach(() => data.clear());

describe('file memory store', () => {
  it('keeps the file text out of the list, and reads it back', async () => {
    const key = episodeKey('netflix', '123');
    await saveFile(key, 'a.srt', TEXT, 1500);
    expect(await getFileMemory(key)).toEqual({ offsetMs: 1500, name: 'a.srt', hasText: true });
    expect(JSON.stringify(data.get(LIST))).not.toContain('00:00:01');
    expect(await getFileText(key)).toBe(TEXT);
  });

  it('drops the text of an entry pushed out of the list', async () => {
    const first = episodeKey('netflix', 'first');
    await saveFile(first, 'first.srt', TEXT, 0);
    for (let i = 0; i < FILE_MEMORY_MAX; i++) await setFileMemory(episodeKey('netflix', `later${i}`), { offsetMs: i + 1 });
    expect((await getFileMemory(first)).hasText).toBeUndefined();
    expect(data.has(textKey(first))).toBe(false);
    expect(await getFileText(first)).toBeNull();
  });

  it('forgets a file but keeps its timing', async () => {
    const key = episodeKey('file', 'episode 3.mkv');
    await saveFile(key, 'a.ass', TEXT, -800);
    await forgetFile(key);
    expect(await getFileMemory(key)).toEqual({ offsetMs: -800 });
    expect(data.has(textKey(key))).toBe(false);
  });

  it('removes the text with an entry that a patch empties', async () => {
    const key = episodeKey('youtube', 'abc');
    await saveFile(key, 'a.srt', TEXT, 0);
    await forgetFile(key);
    await setFileMemory(key, { offsetMs: null });
    expect(await getFileMemory(key)).toEqual({});
    expect(data.has(textKey(key))).toBe(false);
  });
});
