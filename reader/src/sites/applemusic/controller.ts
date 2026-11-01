import type { LrclibLyrics, SongQuery } from '../lrclib';
import type { SongInfo } from '../../lyrics/store';
import { parseLrc } from '../../lyrics/lrc';
import { fileProblem, parseLyricsFile, searchCorrected } from '../../lyrics/manual';
import { offsetApplies, type MemoryPatch, type SongMemory } from '../../lyrics/memory';
import { parseTtml } from '../../lyrics/ttml';
import { SubtitleError } from '../../subtitles/types';
import type { LyricsTiming, ParsedLyrics } from '../../lyrics/types';
import { storefrontNotice, type AppleLyricsKind, type AppleSong } from './bridge';

import type { SongStatus } from '../../lyrics/status';

export type AppleStatus = SongStatus;

export interface ControllerDeps {
  show(parsed: ParsedLyrics, song: SongInfo, isCurrent: () => boolean, offsetMs: number): void;
  clear(): void;
  setStatus(status: AppleStatus): void;
  lrclib(query: SongQuery): Promise<LrclibLyrics | null>;
  /** What the learner set for this song before (the search they corrected, the timing, a file of their own). */
  memory: { get(key: string): Promise<SongMemory>; set(key: string, patch: MemoryPatch): void };
  /** The learner's own search and file are available for the song now playing (null: none is). */
  offerChanges(offer: { guess: { artist: string; title: string }; search(artist: string, title: string): Promise<string | null>; file(text: string): Promise<string | null>; offset(ms: number): void } | null): void;
  /** The storefront of the page now open (`bg` in /bg/album/…), null on a page without one. */
  pageStorefront(): string | null;
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** Lyrics the learner chose (a search they corrected, a file of their own) beat every other source. */
export const MANUAL_RANK = 10;

const memoryKey = (songId: string) => `applemusic:${songId}`;

/** How long Apple's own answer may take before LRCLIB is asked (the page side asks Apple itself after ~1.5 s). */
export const APPLE_WAIT_MS = 6000;

/**
 * Which lyrics are better: Apple's word timing, with romaji, first; Apple's line timing; LRCLIB's synced lyrics
 * (word-timed ones above line-timed); and lyrics with no times last. A better source replaces a worse one that is
 * already on screen, never the other way round.
 */
export function lyricsRank(source: 'apple' | 'lrclib', timing: LyricsTiming, apple?: AppleLyricsKind): number {
  if (timing === 'None') return source === 'apple' ? 1 : 0;
  if (source === 'apple') return timing === 'Word' ? (apple === 'syllable-localized' ? 5 : 4) : 3;
  return timing === 'Word' ? 3 : 2;
}

/**
 * Follows the song that is playing and decides which lyrics to show (docs/pc-reader.md 4.6.1, S3). It holds no
 * browser API: the content script feeds it the page side's messages, so every decision here is tested.
 */
export function createSongController(deps: ControllerDeps) {
  let song: AppleSong | null = null;
  let shownRank = -1;
  let askedLrclib = false;
  let timer: unknown = null;
  let remembered: Promise<SongMemory> = Promise.resolve({});

  const isCurrent = (id: string) => () => song?.songId === id;
  const stopTimer = () => {
    if (timer !== null) deps.clearTimeout(timer);
    timer = null;
  };

  async function askLrclib(forSong: AppleSong): Promise<void> {
    if (askedLrclib) return;
    askedLrclib = true;
    let found: LrclibLyrics | null = null;
    const mem = await remembered;
    try {
      found = await deps.lrclib({ artist: mem.fix?.artist ?? forSong.artist, title: mem.fix?.title ?? forSong.title, durationMs: forSong.durationMs });
    } catch {
      found = null;
    }
    if (song?.songId !== forSong.songId) return;
    if (!found) {
      if (shownRank < 0) deps.setStatus({ kind: 'none' });
      return;
    }
    try {
      const parsed = parseLrc(found.lrc, forSong.durationMs || undefined);
      apply(parsed, forSong, 'lrclib', lyricsRank('lrclib', parsed.timing), mem.offsetMs ?? 0);
    } catch (e) {
      if (shownRank < 0) deps.setStatus({ kind: 'error', message: e instanceof SubtitleError ? e.message : 'These lyrics could not be read.' });
    }
  }

  function apply(parsed: ParsedLyrics, forSong: AppleSong, source: 'apple' | 'lrclib' | 'file', rank: number, offsetMs = 0): void {
    if (rank <= shownRank || parsed.lines.length === 0) return;
    shownRank = rank;
    deps.show(parsed, { title: forSong.title, artist: forSong.artist, source }, isCurrent(forSong.songId), offsetApplies(source) ? offsetMs : 0);
    deps.setStatus({ kind: 'shown' });
    // Apple's lyrics without times: LRCLIB may have them synced.
    if (source === 'apple' && parsed.timing === 'None') void askLrclib(forSong);
  }

  /** The learner's own choices come first: a file they gave this song, then (via `askLrclib`) the search they corrected. */
  function start(forSong: AppleSong, mem: SongMemory): void {
    if (song?.songId !== forSong.songId) return;
    const key = memoryKey(forSong.songId);
    deps.offerChanges({
      guess: { artist: mem.fix?.artist ?? forSong.artist, title: mem.fix?.title ?? forSong.title },
      search: async (artist, title) => {
        let parsed: ParsedLyrics | null;
        try {
          parsed = await searchCorrected({ artist, title, durationMs: forSong.durationMs }, deps.lrclib);
        } catch (e) {
          return fileProblem(e);
        }
        if (song?.songId !== forSong.songId) return null;
        if (!parsed || parsed.lines.length === 0) return `No synced lyrics for ${title}${artist ? ` · ${artist}` : ''}. Check the spelling.`;
        deps.memory.set(key, { fix: { artist, title }, lrc: null });
        shownRank = -1;
        apply(parsed, forSong, 'lrclib', MANUAL_RANK, (await remembered).offsetMs ?? 0);
        return null;
      },
      file: async (text) => {
        let parsed: ParsedLyrics;
        try {
          parsed = parseLyricsFile(text, forSong.durationMs || undefined);
        } catch (e) {
          return fileProblem(e);
        }
        if (song?.songId !== forSong.songId) return null;
        deps.memory.set(key, { lrc: text });
        shownRank = -1;
        apply(parsed, forSong, 'file', MANUAL_RANK, (await remembered).offsetMs ?? 0);
        return null;
      },
      offset: (ms) => deps.memory.set(key, { offsetMs: ms === 0 ? null : ms }),
    });
    if (mem.lrc) {
      try {
        apply(parseLyricsFile(mem.lrc, forSong.durationMs || undefined), forSong, 'file', MANUAL_RANK, mem.offsetMs ?? 0);
      } catch {
        // A stored file that no longer reads is just not used.
      }
    }
  }

  return {
    /** The song that plays now, or null when nothing does. The same song again changes nothing. */
    onSong(next: AppleSong | null): void {
      if (next?.songId === song?.songId) {
        if (next) song = next;
        return;
      }
      stopTimer();
      song = next;
      shownRank = -1;
      askedLrclib = false;
      deps.clear();
      deps.offerChanges(null);
      if (!next) return deps.setStatus({ kind: 'idle' });
      remembered = deps.memory.get(memoryKey(next.songId));
      void remembered.then((mem) => start(next, mem));
      const notice = storefrontNotice(next.accountStorefront, deps.pageStorefront());
      if (notice) return deps.setStatus({ kind: 'notice', message: notice });
      deps.setStatus({ kind: 'waiting' });
      const id = next.songId;
      timer = deps.setTimeout(() => {
        if (song?.songId === id && shownRank < 0) void askLrclib(next);
      }, APPLE_WAIT_MS);
    },

    /** Apple's TTML for a song (the player's own request, or the page side's). Ignored for a song that isn't playing. */
    onLyrics(songId: string, kind: AppleLyricsKind, ttml: string): void {
      if (!song || song.songId !== songId) return;
      try {
        const parsed = parseTtml(ttml);
        apply(parsed, song, 'apple', lyricsRank('apple', parsed.timing, kind));
      } catch (e) {
        if (shownRank < 0) {
          deps.setStatus({ kind: 'error', message: e instanceof SubtitleError ? e.message : 'These lyrics could not be read.' });
          void askLrclib(song);
        }
      }
    },

    /** Apple has no synced lyrics for the song: LRCLIB now. */
    onNoLyrics(songId: string): void {
      if (!song || song.songId !== songId || shownRank >= 0) return;
      stopTimer();
      void askLrclib(song);
    },

    current: () => song,
    dispose: stopTimer,
  };
}
