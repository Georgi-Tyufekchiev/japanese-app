import { SITES } from '../sites/registry';
import { MAX_LINE_CHARS } from './types';

/**
 * What the learner has set for a subtitle file, kept on this PC only (docs/pc-sources.md). Two kinds of entry share
 * one list:
 *  - per episode (`episodeKey`): the file they dropped (its name; the text is kept apart, see below) and its timing
 *  - per show (`showKey`): the timing last used, so the next episode of a show starts with it
 * The list stays small, because every change rewrites all of it: a file's text (100–400 KB for an ASS) is kept under
 * its own storage key (`textKey`) and goes when its entry leaves the list. Pure here; the list and the texts are kept
 * in `chrome.storage.local` (`fileMemoryStore.ts`).
 */
export interface FileMemory {
  offsetMs?: number;
  name?: string;
  /** The episode's file text is kept under `textKey`. */
  hasText?: true;
}

/** Where an entry's file text is kept. */
export const textKey = (entryKey: string) => `onigi-reader:file-text:${entryKey}`;

/** Entries kept (least recently used go first); their texts are in `unlimitedStorage`. */
export const FILE_MEMORY_MAX = 60;
/** A file's text is kept only up to this (a long ASS with its styles is 100–400 KB). */
export const FILE_TEXT_MAX = 1_500_000;
/** A different cut of the video (a recap, a longer intro) puts a file minutes out; more is a different file. */
export const MAX_FILE_OFFSET_MS = 10 * 60_000;

export const clampOffset = (ms: number) => Math.max(-MAX_FILE_OFFSET_MS, Math.min(MAX_FILE_OFFSET_MS, Math.round(ms)));

/** The timing correction that puts a line (starting at `cueStartMs` in the file) at the video's `playerMs`. */
export const offsetToStartAt = (playerMs: number, cueStartMs: number) => clampOffset(playerMs - cueStartMs);

/** One remembered entry as stored, checked: anything of the wrong shape is dropped, never trusted. */
export function readFileMemory(raw: unknown): FileMemory {
  const m = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: FileMemory = {};
  if (typeof m.offsetMs === 'number' && Number.isFinite(m.offsetMs) && Math.abs(m.offsetMs) <= MAX_FILE_OFFSET_MS) out.offsetMs = Math.round(m.offsetMs);
  if (m.hasText === true) {
    out.hasText = true;
    out.name = typeof m.name === 'string' ? m.name.slice(0, MAX_LINE_CHARS) : 'subtitles';
  }
  return out;
}

const part = (value: string) => value.trim().toLowerCase().slice(0, 70);

/** The entry for one video (a YouTube video id, a Netflix title id, a file name). */
export const episodeKey = (site: string, videoId: string) => `ep:${site}:${part(videoId)}`;
/** The entry for a show's timing; sites without episodes (YouTube's channels) have none. */
export const showKey = (site: string, show: string) => `show:${site}:${part(show)}`;

/** Sites whose `show` is a series, so one timing can carry to the next episode: the registry's, and local files (and
 * `crunchyroll`, which has no adapter yet). */
const SERIES_SITES = new Set([...SITES.filter((site) => site.series).map((site) => site.id), 'crunchyroll', 'file']);

/** The keys to look under and write to for the video playing, from the player's `source()`. */
export function memoryKeys(source: { site: string; show: string | null; videoId: string | null }): { episode: string | null; show: string | null } {
  return {
    episode: source.videoId ? episodeKey(source.site, source.videoId) : null,
    show: source.show && SERIES_SITES.has(source.site) ? showKey(source.site, source.show) : null,
  };
}
