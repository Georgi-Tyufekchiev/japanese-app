import { foldName, type LrclibLyrics, type SongQuery } from '@/utils/lrclibPick';

/**
 * The lookup's message and cache (docs/pc-reader.md 4.6). It runs in the background script: the only place with host
 * permission for lrclib.net; Apple's own page policy would not allow it. The choice of a result is `utils/lrclibPick.ts`.
 */
export { DURATION_TOLERANCE_MS, LRCLIB_ORIGIN, lookupLyrics, pickResult, searchUrls, type LrclibLyrics, type SongQuery } from '@/utils/lrclibPick';

/** LRCLIB could not be asked (no network, or it is busy or down): not the same as having no lyrics, never kept. */
export class LrclibUnreachable extends Error {}
export const UNREACHABLE_NOTE = 'Couldn’t reach LRCLIB';

/** The message a content script sends the background script, and the answer. */
export const LRCLIB_MESSAGE = 'onigi-reader:lrclib';
export interface LrclibRequest extends SongQuery {
  type: typeof LRCLIB_MESSAGE;
  /** The learner asked to look it up again: the cache isn't read (what is found is still kept). */
  fresh?: boolean;
}

/** A request from a content script, checked: lengths and types, never trusted as it comes. */
export function readRequest(data: unknown): LrclibRequest | null {
  const m = data as Partial<LrclibRequest> | null;
  if (!m || m.type !== LRCLIB_MESSAGE) return null;
  if (typeof m.title !== 'string' || !m.title.trim() || m.title.length > 300) return null;
  if (typeof m.artist !== 'string' || m.artist.length > 300) return null;
  if (typeof m.durationMs !== 'number' || !Number.isFinite(m.durationMs) || m.durationMs < 0 || m.durationMs > 24 * 3600_000) return null;
  return { type: LRCLIB_MESSAGE, title: m.title, artist: m.artist, durationMs: Math.round(m.durationMs), ...(m.fresh === true ? { fresh: true } : {}) };
}

/** A small least-recently-used list of what was found (and not found), kept as entries so it can be stored as JSON. */
export type CacheEntries = [string, LrclibLyrics | null][];
export const CACHE_MAX = 100;

export const cacheKey = ({ artist, title, durationMs }: SongQuery) => `${foldName(artist)}|${foldName(title)}|${Math.round(durationMs / 1000)}`;

export function remember(entries: CacheEntries, key: string, value: LrclibLyrics | null, max = CACHE_MAX): CacheEntries {
  return [...entries.filter(([k]) => k !== key), [key, value] as [string, LrclibLyrics | null]].slice(-max);
}
