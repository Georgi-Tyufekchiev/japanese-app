import { lookupLyrics } from '@/utils/lrclibPick';

import { getSongLyrics, LrclibError, parseSearchResults, parseSongLyrics, searchSongs, searchVideoSongs } from '../lrclib';

const entry = (over: Record<string, unknown>) => ({
  id: 1,
  trackName: 'Blue Moon Road',
  artistName: 'Test Band',
  albumName: 'Invented',
  duration: 200.4,
  instrumental: false,
  plainLyrics: 'line',
  syncedLyrics: null,
  ...over,
});

const reply = (status: number, body: unknown): typeof fetch =>
  (async () => ({ status, ok: status >= 200 && status < 300, json: async () => body })) as unknown as typeof fetch;

const code = async (promise: Promise<unknown>) => ((await promise.catch((e) => e)) as LrclibError).code;

describe('LRCLIB parsing', () => {
  it('puts synced results first, then title matches, keeping LRCLIB order otherwise', () => {
    const results = parseSearchResults(
      [
        entry({ id: 1, trackName: 'Other', syncedLyrics: null }),
        entry({ id: 2, trackName: 'Other too', syncedLyrics: '[00:01.00]a' }),
        entry({ id: 3, trackName: 'Blue Moon Road', syncedLyrics: '[00:01.00]a' }),
        entry({ id: 4, trackName: 'Blue Moon Road', syncedLyrics: null }),
        { nonsense: true },
      ],
      'blue moon',
    );
    expect(results.map((r) => r.id)).toEqual([3, 2, 4, 1]);
    expect(results[0]).toEqual({ id: 3, title: 'Blue Moon Road', artist: 'Test Band', album: 'Invented', durationSec: 200, hasSynced: true, instrumental: false });
  });

  it('reads a song, with null for lyrics it does not have', () => {
    expect(parseSongLyrics(entry({ id: 9, syncedLyrics: '[00:01.00]a', plainLyrics: '  ' }))).toEqual({
      id: 9,
      title: 'Blue Moon Road',
      artist: 'Test Band',
      durationSec: 200,
      synced: '[00:01.00]a',
      plain: null,
    });
  });

  it('refuses what is not a list or a song', () => {
    expect(() => parseSearchResults({ id: 1 })).toThrow(LrclibError);
    expect(() => parseSongLyrics('x')).toThrow(LrclibError);
    expect(() => parseSongLyrics({ trackName: 'no id' })).toThrow(LrclibError);
  });
});

describe('LRCLIB calls', () => {
  it('searches with a generic client header and the query encoded', async () => {
    const fetchFn = jest.fn(reply(200, [entry({ syncedLyrics: '[00:01.00]a' })]));
    const results = await searchSongs(' blue moon ', { fetchFn: fetchFn as unknown as typeof fetch });
    expect(results).toHaveLength(1);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://lrclib.net/api/search?q=blue%20moon');
    expect(init.headers).toEqual({ 'Lrclib-Client': 'KanjiApp', Accept: 'application/json' });
    expect(await searchSongs('  ', { fetchFn: fetchFn as unknown as typeof fetch })).toEqual([]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('fetches a song by id', async () => {
    const song = await getSongLyrics(12, { fetchFn: reply(200, entry({ id: 12, syncedLyrics: '[00:01.00]a' })) });
    expect(song).toMatchObject({ id: 12, synced: '[00:01.00]a' });
  });

  it('maps failures to typed errors', async () => {
    expect(await code(getSongLyrics(1, { fetchFn: reply(404, {}) }))).toBe('not-found');
    expect(await code(getSongLyrics(1, { fetchFn: reply(500, {}) }))).toBe('bad-response');
    expect(await code(searchSongs('x', { fetchFn: reply(200, { not: 'a list' }) }))).toBe('bad-response');
    const notJson = (async () => ({ status: 200, ok: true, json: async () => { throw new SyntaxError('x'); } })) as unknown as typeof fetch;
    expect(await code(searchSongs('x', { fetchFn: notJson }))).toBe('bad-response');
    const down = (async () => { throw new TypeError('Network request failed'); }) as unknown as typeof fetch;
    expect(await code(searchSongs('x', { fetchFn: down }))).toBe('offline');
  });

  it('times out when the answer does not come', async () => {
    const hang = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      })) as unknown as typeof fetch;
    expect(await code(searchSongs('x', { fetchFn: hang, timeoutMs: 20 }))).toBe('timeout');
  });
});

describe('searchVideoSongs', () => {
  const LRC = '[00:01.00]a';
  const reading = { artist: 'Test Band', title: 'Blue Moon Road', durationMs: 201_000 };
  /** Answers per search: the exact one (`track_name`), then the free one (`q`). */
  const net = (exact: unknown, free: unknown) => {
    const calls: string[] = [];
    const fetchFn = (async (url: string) => {
      calls.push(url);
      return { status: 200, ok: true, json: async () => (url.includes('track_name') ? exact : free) };
    }) as unknown as typeof fetch;
    return { calls, fetchFn };
  };
  const versions = [
    entry({ id: 1, duration: 260, syncedLyrics: LRC }),
    entry({ id: 2, duration: 198, syncedLyrics: LRC }),
    entry({ id: 3, duration: 201, syncedLyrics: null }),
    entry({ id: 4, duration: 202, syncedLyrics: LRC }),
    entry({ id: 5, duration: 201, syncedLyrics: LRC, instrumental: true }),
  ];

  it('puts the one Onigi Reader takes for the same video first, then the nearest in length', async () => {
    const { calls, fetchFn } = net(versions, []);
    const { results, bestId } = await searchVideoSongs([reading], { fetchFn });
    const reader = await lookupLyrics(reading, async () => versions);
    expect(bestId).toBe(4);
    expect(bestId).toBe(reader?.id);
    expect(results.map((r) => r.id)).toEqual([4, 2, 1, 3]);
    expect(calls).toHaveLength(1);
  });

  it('goes on to the free search and the other reading; with no version of that length, nothing is the best', async () => {
    const { calls, fetchFn } = net([], [versions[0]]);
    const other = { ...reading, artist: 'Blue Moon Road', title: 'Test Band' };
    expect(await searchVideoSongs([reading, other], { fetchFn })).toMatchObject({ results: [{ id: 1 }], bestId: null });
    expect(calls).toHaveLength(4);
  });

  it('an unknown length takes a timed one; no network is an error, not "nothing found"', async () => {
    expect((await searchVideoSongs([{ ...reading, durationMs: 0 }], { fetchFn: net(versions, []).fetchFn })).bestId).toBe(1);
    const offline = (async () => Promise.reject(new TypeError('Network request failed'))) as unknown as typeof fetch;
    expect(await code(searchVideoSongs([reading], { fetchFn: offline }))).toBe('offline');
  });
});
