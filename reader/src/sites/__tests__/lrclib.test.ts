import { describe, expect, it } from 'vitest';

import { LRCLIB_MESSAGE, cacheKey, lookupLyrics, pickResult, readRequest, remember, searchUrls, type LrclibLyrics } from '../lrclib';

const query = { artist: 'YOASOBI', title: '夜に駆ける', durationMs: 261000 };
const entry = (over: Record<string, unknown>) => ({
  trackName: '夜に駆ける',
  artistName: 'YOASOBI',
  duration: 261,
  instrumental: false,
  syncedLyrics: '[00:01.00]a',
  plainLyrics: 'a',
  ...over,
});

describe('pickResult', () => {
  it('prefers synced lyrics of the closest length', () => {
    const found = pickResult([entry({ duration: 262.5, syncedLyrics: '[00:01.00]far' }), entry({ duration: 261.5, syncedLyrics: '[00:01.00]near' })], query);
    expect(found?.lrc).toBe('[00:01.00]near');
    expect(found?.synced).toBe(true);
  });

  it('falls back to plain lyrics of the right length, and says they are not synced', () => {
    const found = pickResult([entry({ syncedLyrics: null })], query);
    expect(found).toMatchObject({ lrc: 'a', synced: false });
  });

  it('refuses the wrong length, the wrong title, an instrumental and an empty list', () => {
    expect(pickResult([entry({ duration: 300 })], query)).toBeNull();
    expect(pickResult([entry({ trackName: '別の曲' })], query)).toBeNull();
    expect(pickResult([entry({ instrumental: true })], query)).toBeNull();
    expect(pickResult([], query)).toBeNull();
    expect(pickResult({ message: 'error' }, query)).toBeNull();
  });

  it('takes any length when the length is unknown, and ignores spacing and width in the title', () => {
    expect(pickResult([entry({ duration: 400, trackName: '夜に 駆ける' })], { ...query, durationMs: 0 })).not.toBeNull();
  });
});

describe('the record id', () => {
  it('is the chosen record’s, not another’s', () => {
    expect(pickResult([entry({ id: 1, duration: 262.5 }), entry({ id: 2, duration: 261 })], query)?.id).toBe(2);
    expect(pickResult([entry({ id: 1, duration: 300 }), entry({ duration: 261 })], query)).not.toHaveProperty('id');
  });

  it.each([0, -1, 1.5, '7', Number.MAX_SAFE_INTEGER + 1, null])('is left out when it is %j, and the lyrics are still found', (id) => {
    const found = pickResult([entry({ id })], query);
    expect(found?.lrc).toBe('[00:01.00]a');
    expect(found).not.toHaveProperty('id');
  });
});

describe('lookupLyrics', () => {
  it('tries the searches in order and stops at the first that fits', async () => {
    const asked: string[] = [];
    const found = await lookupLyrics(query, async (url) => {
      asked.push(url);
      return url.includes('track_name') ? [] : [entry({})];
    });
    expect(found?.synced).toBe(true);
    expect(asked).toHaveLength(2);
    expect(asked[0]).toContain('https://lrclib.net/api/search?track_name=');
  });

  it('is null without a title, and when every search fails', async () => {
    expect(await lookupLyrics({ ...query, title: ' ' }, async () => [entry({})])).toBeNull();
    expect(await lookupLyrics(query, async () => null)).toBeNull();
  });

  it('does not search for the artist when there is none', () => {
    expect(searchUrls({ artist: '', title: 'x', durationMs: 0 })).toHaveLength(1);
  });
});

describe('readRequest', () => {
  it('accepts a song query and rejects the rest', () => {
    expect(readRequest({ type: LRCLIB_MESSAGE, ...query })).toEqual({ type: LRCLIB_MESSAGE, ...query });
    expect(readRequest({ type: 'other', ...query })).toBeNull();
    expect(readRequest({ type: LRCLIB_MESSAGE, ...query, title: '' })).toBeNull();
    expect(readRequest({ type: LRCLIB_MESSAGE, ...query, title: 'x'.repeat(301) })).toBeNull();
    expect(readRequest({ type: LRCLIB_MESSAGE, ...query, durationMs: -1 })).toBeNull();
    expect(readRequest({ type: LRCLIB_MESSAGE, ...query, artist: 5 })).toBeNull();
    expect(readRequest(null)).toBeNull();
  });

  it('keeps fresh only when it is true', () => {
    expect(readRequest({ type: LRCLIB_MESSAGE, ...query, fresh: true })).toEqual({ type: LRCLIB_MESSAGE, ...query, fresh: true });
    expect(readRequest({ type: LRCLIB_MESSAGE, ...query, fresh: 'yes' })).toEqual({ type: LRCLIB_MESSAGE, ...query });
    expect(readRequest({ type: LRCLIB_MESSAGE, ...query, fresh: false })).not.toHaveProperty('fresh');
  });
});

describe('the cache', () => {
  const lyrics: LrclibLyrics = { lrc: 'a', synced: true, trackName: 't', artistName: 'a' };

  it('keeps a song once, newest last, and drops the oldest past the limit', () => {
    let entries = remember([], 'a', lyrics, 2);
    entries = remember(entries, 'b', lyrics, 2);
    entries = remember(entries, 'a', lyrics, 2);
    expect(entries.map(([k]) => k)).toEqual(['b', 'a']);
    expect(remember(entries, 'c', lyrics, 2).map(([k]) => k)).toEqual(['a', 'c']);
  });

  it('keys by folded names and the length in seconds', () => {
    expect(cacheKey(query)).toBe(cacheKey({ ...query, durationMs: 261400, title: '夜に 駆ける' }));
    expect(cacheKey(query)).not.toBe(cacheKey({ ...query, durationMs: 270000 }));
  });
});
