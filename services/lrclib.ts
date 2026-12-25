import { pickResult, searchUrls, type SongQuery } from '@/utils/lrclibPick';

/**
 * LRCLIB (https://lrclib.net/api): search a song and fetch its lyrics (docs/songs.md 11.3). The app's first network
 * call, made only on the learner's own request. Sends a generic client name and nothing about the learner. The
 * parsing of the JSON is pure and exported, so tests run without the network.
 */

const BASE_URL = 'https://lrclib.net/api';
const CLIENT_NAME = 'KanjiApp';
export const LRCLIB_TIMEOUT_MS = 10_000;

export type LrclibErrorCode = 'offline' | 'timeout' | 'not-found' | 'bad-response';

export class LrclibError extends Error {
  readonly code: LrclibErrorCode;
  constructor(code: LrclibErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'LrclibError';
    this.code = code;
  }
}

export interface SongSearchResult {
  id: number;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  hasSynced: boolean;
  instrumental: boolean;
}

export interface SongLyrics {
  id: number;
  title: string;
  artist: string;
  durationSec: number;
  /** The LRC text (`[mm:ss.xx] line`), or null when the song has no timed lyrics. */
  synced: string | null;
  plain: string | null;
}

export interface LrclibOptions {
  /** For tests; defaults to the global `fetch`. */
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value : null);
const seconds = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0);
const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

function parseResult(raw: unknown): SongSearchResult | null {
  const r = record(raw);
  if (!r || typeof r.id !== 'number' || !Number.isInteger(r.id)) return null;
  const title = str(r.trackName) || str(r.name);
  if (!title) return null;
  return {
    id: r.id,
    title,
    artist: str(r.artistName),
    album: str(r.albumName),
    durationSec: seconds(r.duration),
    hasSynced: text(r.syncedLyrics) !== null,
    instrumental: r.instrumental === true,
  };
}

/** The `/api/search` answer: synced results first, then those whose title holds the query; otherwise in LRCLIB's order. */
export function parseSearchResults(json: unknown, query = ''): SongSearchResult[] {
  if (!Array.isArray(json)) throw new LrclibError('bad-response', 'LRCLIB search did not return a list');
  const needle = query.trim().toLowerCase();
  const results = json.map(parseResult).filter((r): r is SongSearchResult => r !== null);
  const rank = (r: SongSearchResult) => (r.hasSynced ? 0 : 2) + (needle && r.title.toLowerCase().includes(needle) ? 0 : 1);
  return results.map((r, i) => ({ r, i })).sort((a, b) => rank(a.r) - rank(b.r) || a.i - b.i).map(({ r }) => r);
}

/** The `/api/get/{id}` answer. */
export function parseSongLyrics(json: unknown): SongLyrics {
  const r = record(json);
  if (!r || typeof r.id !== 'number') throw new LrclibError('bad-response', 'LRCLIB song did not look like a song');
  return {
    id: r.id,
    title: str(r.trackName) || str(r.name),
    artist: str(r.artistName),
    durationSec: seconds(r.duration),
    synced: text(r.syncedLyrics),
    plain: text(r.plainLyrics),
  };
}

async function getJson(url: string, options: LrclibOptions): Promise<unknown> {
  const fetchFn = options.fetchFn ?? fetch;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? LRCLIB_TIMEOUT_MS);
  try {
    const response = await fetchFn(url, {
      headers: { 'Lrclib-Client': CLIENT_NAME, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (response.status === 404) throw new LrclibError('not-found');
    if (!response.ok) throw new LrclibError('bad-response', `LRCLIB answered ${response.status}`);
    try {
      return await response.json();
    } catch {
      if (timedOut) throw new LrclibError('timeout');
      throw new LrclibError('bad-response', 'LRCLIB answer was not JSON');
    }
  } catch (error) {
    if (error instanceof LrclibError) throw error;
    // An aborted request is the timeout here (nothing else aborts it); any other failure of `fetch` is no network.
    if (timedOut) throw new LrclibError('timeout');
    throw new LrclibError('offline', error instanceof Error ? error.message : undefined);
  } finally {
    clearTimeout(timer);
  }
}

export async function searchSongs(query: string, options: LrclibOptions = {}): Promise<SongSearchResult[]> {
  const q = query.trim();
  if (!q) return [];
  return parseSearchResults(await getJson(`${BASE_URL}/search?q=${encodeURIComponent(q)}`, options), q);
}

/** A video's songs: what was found, and which of them is the one Onigi Reader would take for the same video. */
export interface VideoSongs {
  results: SongSearchResult[];
  bestId: number | null;
}

/**
 * The songs a video may be, from its readings (`songReadings`): the searches Onigi Reader makes, in its order, until one has
 * the song in the video's length. That one comes first; the others are there to choose from, the nearest in length first.
 */
export async function searchVideoSongs(readings: readonly SongQuery[], options: LrclibOptions = {}): Promise<VideoSongs> {
  const found = new Map<number, SongSearchResult>();
  let bestId: number | null = null;
  search: for (const reading of readings) {
    for (const url of searchUrls(reading)) {
      const json = await getJson(url, options);
      for (const r of parseSearchResults(json, reading.title)) if (!r.instrumental) found.set(r.id, r);
      bestId = pickResult(json, reading)?.id ?? null;
      if (bestId !== null) break search;
    }
  }
  const sec = (readings[0]?.durationMs ?? 0) / 1000;
  const rank = (r: SongSearchResult) => (r.id === bestId ? 0 : r.hasSynced ? 1 : 2);
  const far = (r: SongSearchResult) => (sec > 0 && r.durationSec > 0 ? Math.abs(r.durationSec - sec) : sec > 0 ? Infinity : 0);
  const results = [...found.values()].sort((a, b) => rank(a) - rank(b) || (far(a) === far(b) ? 0 : far(a) - far(b)));
  return { results, bestId };
}

export async function getSongLyrics(id: number, options: LrclibOptions = {}): Promise<SongLyrics> {
  return parseSongLyrics(await getJson(`${BASE_URL}/get/${encodeURIComponent(String(id))}`, options));
}
