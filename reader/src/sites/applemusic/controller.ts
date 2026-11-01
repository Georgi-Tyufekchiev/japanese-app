import type { LrclibLyrics, SongQuery } from '../lrclib';
import type { SongInfo } from '../../lyrics/store';
import { parseLrc } from '../../lyrics/lrc';
import { parseTtml } from '../../lyrics/ttml';
import { SubtitleError } from '../../subtitles/types';
import type { LyricsTiming, ParsedLyrics } from '../../lyrics/types';
import { storefrontNotice, type AppleLyricsKind, type AppleSong } from './bridge';

/** What the panel says when it has no lyrics to show. */
export type AppleStatus =
  | { kind: 'idle' }
  | { kind: 'waiting' }
  | { kind: 'shown' }
  | { kind: 'none' }
  | { kind: 'notice'; message: string }
  | { kind: 'error'; message: string };

export interface ControllerDeps {
  show(parsed: ParsedLyrics, song: SongInfo, isCurrent: () => boolean): void;
  clear(): void;
  setStatus(status: AppleStatus): void;
  lrclib(query: SongQuery): Promise<LrclibLyrics | null>;
  /** The storefront of the page now open (`bg` in /bg/album/…), null on a page without one. */
  pageStorefront(): string | null;
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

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

  const isCurrent = (id: string) => () => song?.songId === id;
  const stopTimer = () => {
    if (timer !== null) deps.clearTimeout(timer);
    timer = null;
  };

  async function askLrclib(forSong: AppleSong): Promise<void> {
    if (askedLrclib) return;
    askedLrclib = true;
    let found: LrclibLyrics | null = null;
    try {
      found = await deps.lrclib({ artist: forSong.artist, title: forSong.title, durationMs: forSong.durationMs });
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
      apply(parsed, forSong, 'lrclib', lyricsRank('lrclib', parsed.timing));
    } catch (e) {
      if (shownRank < 0) deps.setStatus({ kind: 'error', message: e instanceof SubtitleError ? e.message : 'These lyrics could not be read.' });
    }
  }

  function apply(parsed: ParsedLyrics, forSong: AppleSong, source: 'apple' | 'lrclib', rank: number): void {
    if (rank <= shownRank || parsed.lines.length === 0) return;
    shownRank = rank;
    deps.show(parsed, { title: forSong.title, artist: forSong.artist, source }, isCurrent(forSong.songId));
    deps.setStatus({ kind: 'shown' });
    // Apple's lyrics without times: LRCLIB may have them synced.
    if (source === 'apple' && parsed.timing === 'None') void askLrclib(forSong);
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
      if (!next) return deps.setStatus({ kind: 'idle' });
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
