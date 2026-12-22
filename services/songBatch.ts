/**
 * Doing the song steps for many songs, one after another (docs/songs.md 14): finding translations for the songs
 * without one, and adding a list of songs (lyrics, video, translation). Every network request starts from the learner's
 * tap; nothing is sent about the learner. LyricsTranslate answers a burst with 403, so translation requests keep
 * `TRANSLATION_GAP_MS` between songs, and a busy answer stops the loop (what was done stays). Lyrics from LRCLIB go
 * `LYRICS_GAP_MS` apart.
 */
import type { AddItem } from '@/utils/songStarter';

import { importSong, SongImportError } from './db/songImport';
import { setSongNames, setSongVideo } from './db/songs';
import { getSongTranslation } from './db/songTranslations';
import { LrclibError } from './lrclib';
import { fetchTranslationForSong, type TranslationResult } from './songTranslation';

export const TRANSLATION_GAP_MS = 3000;
export const LYRICS_GAP_MS = 500;

export const BUSY_MESSAGE = 'LyricsTranslate is busy — try again later';
/** Apple's translation needs its languages on the phone (docs/songs.md 14). */
export const MACHINE_DOWNLOAD_MESSAGE = 'For a machine translation, download Japanese and English in Settings › Apps › Translate';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

let lastTranslationAt = 0;

/** Forgets the last request (tests). */
export function resetTranslationThrottle(): void {
  lastTranslationAt = 0;
}

/** Waits until `TRANSLATION_GAP_MS` has passed since the last translation request began, then counts a new one. */
export async function takeTranslationSlot(): Promise<void> {
  const wait = lastTranslationAt + TRANSLATION_GAP_MS - Date.now();
  if (lastTranslationAt > 0 && wait > 0) await sleep(wait);
  lastTranslationAt = Date.now();
}

/** `fetchTranslationForSong` after taking a slot: never two translation requests closer than `TRANSLATION_GAP_MS`. */
export async function fetchTranslationSpaced(songId: number): Promise<TranslationResult> {
  await takeTranslationSlot();
  return fetchTranslationNow(songId);
}

async function fetchTranslationNow(songId: number): Promise<TranslationResult> {
  try {
    return await fetchTranslationForSong(songId);
  } catch {
    return { status: 'bad-response' };
  }
}

/** The answer that means LyricsTranslate is turning requests away (403 / 429 reach us as a bad response). */
export const isBusy = (result: TranslationResult): boolean => result.status === 'bad-response';

export interface FindReport {
  /** Songs tried. */
  done: number;
  /** Songs that got a translation. */
  found: number;
  busy: boolean;
  offline: boolean;
  cancelled: boolean;
  /** A song had no human translation, and Apple's Japanese and English are not on the phone. */
  machineNotDownloaded: boolean;
}

export interface BatchHooks<P> {
  /** True when the learner stopped the loop: it ends after the song it is on. */
  isCancelled?: () => boolean;
  onProgress?: (progress: P) => void;
}

/**
 * Finds a translation for each of the songs, one after another; stops when LyricsTranslate is busy or the phone is
 * offline. A song that has only a machine translation is tried again for a human one (which replaces it). A pasted
 * one that is no longer shown is left alone: only the learner replaces their own paste.
 */
export async function findTranslations(songIds: readonly number[], hooks: BatchHooks<{ index: number; total: number }> = {}): Promise<FindReport> {
  const report: FindReport = { done: 0, found: 0, busy: false, offline: false, cancelled: false, machineNotDownloaded: false };
  for (let n = 0; n < songIds.length; n += 1) {
    if (hooks.isCancelled?.()) {
      report.cancelled = true;
      break;
    }
    const stored = await getSongTranslation(songIds[n], { includeStale: true })?.catch(() => null);
    if (stored?.stale && stored.source === 'paste') continue;
    // The slot first, so the count shows the song being fetched, not the one waiting for its turn.
    await takeTranslationSlot();
    if (hooks.isCancelled?.()) {
      report.cancelled = true;
      break;
    }
    hooks.onProgress?.({ index: n + 1, total: songIds.length });
    const result = await fetchTranslationNow(songIds[n]);
    report.done += 1;
    if (result.status === 'ok') report.found += 1;
    else if (isBusy(result)) {
      report.busy = true;
      break;
    } else if (result.status === 'offline') {
      report.offline = true;
      break;
    } else if (result.status === 'machine-not-downloaded') report.machineNotDownloaded = true;
  }
  return report;
}

export interface AddProgress {
  index: number;
  total: number;
  title: string;
}

export interface AddReport {
  added: number;
  noLyrics: number;
  failed: number;
  withTranslation: number;
  /** LyricsTranslate turned requests away: the rest were added without trying for a translation. */
  busy: boolean;
  offline: boolean;
  cancelled: boolean;
  /** The song ids added, in order. */
  songIds: number[];
}

/**
 * Adds the songs one after another: their lyrics (`importSong`, which skips a song already added), the video when one is
 * given, then the translation. A song that fails is counted and the loop goes on; offline ends it.
 */
export async function addSongs(items: readonly AddItem[], hooks: BatchHooks<AddProgress> = {}): Promise<AddReport> {
  const report: AddReport = { added: 0, noLyrics: 0, failed: 0, withTranslation: 0, busy: false, offline: false, cancelled: false, songIds: [] };
  for (let n = 0; n < items.length; n += 1) {
    if (n > 0) await sleep(LYRICS_GAP_MS);
    if (hooks.isCancelled?.()) {
      report.cancelled = true;
      break;
    }
    const item = items[n];
    hooks.onProgress?.({ index: n + 1, total: items.length, title: item.title });
    let songId: number;
    try {
      songId = await importSong(item.lrclibId);
    } catch (error) {
      if (error instanceof SongImportError) report.noLyrics += 1;
      else if (error instanceof LrclibError && error.code === 'offline') {
        report.offline = true;
        break;
      } else report.failed += 1;
      continue;
    }
    report.added += 1;
    report.songIds.push(songId);
    // the starter list's own artist and title, not LRCLIB's ("Twice (25)")
    if (item.artist.trim() && item.title.trim()) {
      try {
        await setSongNames(songId, item.artist, item.title);
      } catch {
        // the song is added under LRCLIB's names; the next start corrects them
      }
    }
    if (item.videoId) {
      try {
        await setSongVideo(songId, item.videoId);
      } catch {
        // the song is added; the video can be set from its menu
      }
    }
    if (!report.busy) {
      const result = await fetchTranslationSpaced(songId);
      if (result.status === 'ok') report.withTranslation += 1;
      else if (isBusy(result)) report.busy = true;
    }
  }
  return report;
}
