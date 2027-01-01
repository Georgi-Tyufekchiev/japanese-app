import { afterEach, describe, expect, it, vi } from 'vitest';

import { cacheKey, LRCLIB_MESSAGE, type LrclibRequest } from '../lrclib';
import { findLyrics } from '../lrclibBackground';

const stored: Record<string, unknown> = {};
vi.mock('wxt/browser', () => ({
  browser: {
    storage: {
      local: {
        get: async (key: string) => ({ [key]: stored[key] }),
        set: async (values: Record<string, unknown>) => void Object.assign(stored, values),
      },
    },
  },
}));

const request: LrclibRequest = { type: LRCLIB_MESSAGE, artist: 'A', title: 'うた', durationMs: 60_000 };
const cached = { lrc: '[00:01.00]まえ', synced: true, trackName: 'うた', artistName: 'A' };
const record = { id: 5, trackName: 'うた', artistName: 'A', duration: 60, syncedLyrics: '[00:01.00]いま' };
const server = () => {
  const fetch = vi.fn(async () => ({ ok: true, json: async () => [record] }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

afterEach(() => vi.unstubAllGlobals());

describe('findLyrics and the cache', () => {
  it('serves a cached song with no fetch', async () => {
    stored['onigi-reader:lrclib'] = [[cacheKey(request), cached]];
    const fetch = server();
    expect(await findLyrics(request)).toEqual(cached);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('asks LRCLIB when fresh, and remembers what it finds', async () => {
    stored['onigi-reader:lrclib'] = [[cacheKey(request), cached]];
    const fetch = server();
    expect(await findLyrics({ ...request, fresh: true })).toMatchObject({ id: 5, lrc: '[00:01.00]いま' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await findLyrics(request)).toMatchObject({ id: 5 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('LRCLIB out of reach', () => {
  const other: LrclibRequest = { ...request, title: 'べつのうた' };
  const answers = (response: () => Promise<unknown>) => vi.stubGlobal('fetch', vi.fn(response));

  it('is not "no lyrics": no network, busy or down', async () => {
    for (const response of [() => Promise.reject(new Error('offline')), async () => ({ ok: false, status: 429 }), async () => ({ ok: false, status: 503 })]) {
      answers(response);
      expect(await findLyrics(other)).toBe('offline');
    }
    expect(JSON.stringify(stored['onigi-reader:lrclib'] ?? [])).not.toContain('べつのうた');
  });

  it('is not said when it answered that it has nothing', async () => {
    answers(async () => ({ ok: false, status: 404 }));
    expect(await findLyrics(other)).toBeNull();
    answers(async () => ({ ok: true, json: async () => [] }));
    expect(await findLyrics(other)).toBeNull();
  });
});
