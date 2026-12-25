import { MAX_FILE_CHARS } from '../subtitles/types';

/**
 * LRCLIB (lrclib.net, docs/pc-reader.md 4.6): free, open time-synced lyrics read without an account. The lookup runs
 * in the background script (the only place with host permission for lrclib.net; Apple's own page policy would not
 * allow it), with the fetch injected here so the choice of a result can be tested.
 */
export const LRCLIB_ORIGIN = 'https://lrclib.net';

/** A version of the song within this many ms of the one playing is the same recording (pc-reader.md 4.6: ±2 s). */
export const DURATION_TOLERANCE_MS = 2000;

export interface SongQuery {
  artist: string;
  title: string;
  /** 0 when unknown. */
  durationMs: number;
}

interface LrclibResult {
  id?: unknown;
  trackName?: unknown;
  artistName?: unknown;
  duration?: unknown;
  instrumental?: unknown;
  syncedLyrics?: unknown;
  plainLyrics?: unknown;
}

/** What the lookup found: the lyrics as an LRC (timed) or plain text, and what LRCLIB calls the track. */
export interface LrclibLyrics {
  lrc: string;
  synced: boolean;
  trackName: string;
  artistName: string;
  /** LRCLIB's id of this record; absent when it gave none that can be trusted, and in lyrics cached before ids were kept. */
  id?: number;
}

const text = (v: unknown): string => (typeof v === 'string' && v.length <= MAX_FILE_CHARS ? v : '');

/** The searches, most exact first: title and artist, then one free-text query. */
export function searchUrls({ artist, title }: SongQuery): string[] {
  const params = (entries: Record<string, string>) => new URLSearchParams(entries).toString();
  const urls = [`${LRCLIB_ORIGIN}/api/search?${params({ track_name: title, artist_name: artist })}`];
  if (artist) urls.push(`${LRCLIB_ORIGIN}/api/search?${params({ q: `${artist} ${title}` })}`);
  return urls;
}

const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s　・·\-–—_'’"“”「」『』()（）【】[\]]/g, '');

/**
 * The best result of a search: synced lyrics of a version of the right length (closest first, an instrumental never),
 * else synced lyrics of any length when the length is unknown, else plain lyrics of the right length. Null when
 * nothing fits: a wrong song's lyrics are worse than none.
 */
export function pickResult(results: unknown, query: SongQuery): LrclibLyrics | null {
  if (!Array.isArray(results)) return null;
  const wanted = fold(query.title);
  const candidates = (results as LrclibResult[])
    .filter((r) => r && typeof r === 'object' && r.instrumental !== true)
    .map((r) => ({
      r,
      synced: text(r.syncedLyrics),
      plain: text(r.plainLyrics),
      gap: typeof r.duration === 'number' && query.durationMs > 0 ? Math.abs(r.duration * 1000 - query.durationMs) : null,
      sameTitle: fold(text(r.trackName)) === wanted,
    }))
    .filter((c) => c.sameTitle && (c.synced || c.plain))
    .filter((c) => c.gap === null || c.gap <= DURATION_TOLERANCE_MS);
  const best = (list: typeof candidates) => [...list].sort((a, b) => (a.gap ?? 1e9) - (b.gap ?? 1e9))[0];
  const synced = best(candidates.filter((c) => c.synced));
  const chosen = synced ?? best(candidates);
  if (!chosen) return null;
  const { id } = chosen.r;
  return {
    ...(typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? { id } : {}),
    lrc: synced ? chosen.synced : chosen.plain,
    synced: !!synced,
    trackName: text(chosen.r.trackName),
    artistName: text(chosen.r.artistName),
  };
}

/** Searches in order and returns the first result that fits. `getJson` returns null on any failure. */
export async function lookupLyrics(query: SongQuery, getJson: (url: string) => Promise<unknown>): Promise<LrclibLyrics | null> {
  if (!query.title.trim()) return null;
  for (const url of searchUrls(query)) {
    const found = pickResult(await getJson(url), query);
    if (found) return found;
  }
  return null;
}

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

export const cacheKey = ({ artist, title, durationMs }: SongQuery) => `${fold(artist)}|${fold(title)}|${Math.round(durationMs / 1000)}`;

export function remember(entries: CacheEntries, key: string, value: LrclibLyrics | null, max = CACHE_MAX): CacheEntries {
  return [...entries.filter(([k]) => k !== key), [key, value] as [string, LrclibLyrics | null]].slice(-max);
}
