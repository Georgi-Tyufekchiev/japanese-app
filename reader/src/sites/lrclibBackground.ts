import { browser } from 'wxt/browser';

import { cacheKey, LRCLIB_ORIGIN, lookupLyrics, remember, type CacheEntries, type LrclibLyrics, type LrclibRequest } from './lrclib';
import { APPLE_MUSIC, originsOf, YOUTUBE } from './registry';

/** Pages whose content scripts may ask for lyrics (pc-reader.md 10.3: a site we don't run on can't use the lookup). */
const SENDER_PREFIXES = [APPLE_MUSIC, YOUTUBE].flatMap(originsOf);

const CACHE_KEY = 'onigi-reader:lrclib';
const TIMEOUT_MS = 8000;

export const isAllowedSender = (url: string | undefined) => !!url && SENDER_PREFIXES.some((prefix) => url.startsWith(prefix));

/** LRCLIB's answer; `unreachable` is told when there is none to be had now (no network, busy, down). */
async function getJson(url: string, unreachable: () => void): Promise<unknown> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), credentials: 'omit' });
    if (response.status === 429 || response.status >= 500) unreachable();
    return response.ok ? await response.json() : null;
  } catch {
    unreachable();
    return null;
  }
}

/**
 * The record with that number, for a song the phone asked for. Not cached: the phone's key says whether it is the one.
 * `offline`: LRCLIB can't be asked now. `lyrics`: it has nothing under the number.
 */
export async function lyricsById(id: number): Promise<{ synced: string; plain: string } | 'offline' | 'lyrics'> {
  try {
    const response = await fetch(`${LRCLIB_ORIGIN}/api/get/${id}`, { signal: AbortSignal.timeout(TIMEOUT_MS), credentials: 'omit' });
    if (!response.ok) return response.status === 429 || response.status >= 500 ? 'offline' : 'lyrics';
    const body = (await response.json()) as { syncedLyrics?: unknown; plainLyrics?: unknown } | null;
    const text = (value: unknown) => (typeof value === 'string' ? value : '');
    return { synced: text(body?.syncedLyrics), plain: text(body?.plainLyrics) };
  } catch {
    return 'offline';
  }
}

async function loadCache(): Promise<CacheEntries> {
  try {
    const stored = (await browser.storage.local.get(CACHE_KEY))[CACHE_KEY];
    return Array.isArray(stored) ? (stored as CacheEntries) : [];
  } catch {
    return [];
  }
}

/**
 * Finds a song's lyrics on LRCLIB, from this PC's cache when it has them (lyrics are kept here only, never shared:
 * pc-reader.md 4.6). Only what was found is cached: a failed or empty search is tried again next time.
 * `fresh` asks LRCLIB even when the song is cached. `offline`: nothing was found and not every search got an answer.
 */
export async function findLyrics(request: LrclibRequest): Promise<LrclibLyrics | 'offline' | null> {
  const key = cacheKey(request);
  const cache = await loadCache();
  const cached = request.fresh ? null : cache.find(([k]) => k === key)?.[1];
  if (cached) return cached;
  let offline = false;
  const found = await lookupLyrics(request, (url) => getJson(url, () => (offline = true)));
  if (found) void browser.storage.local.set({ [CACHE_KEY]: remember(cache, key, found) }).catch(() => undefined);
  return found ?? (offline ? 'offline' : null);
}
