import { parseTtml } from '../../lyrics/ttml';
import type { SongStatus } from '../../lyrics/status';
import { SubtitleError } from '../../subtitles/types';
import { APPLE_MUSIC } from '../registry';
import { createSongSession, lyricsRank, type SongDeps, type SongTrack } from '../shared/songSession';
import { storefrontNotice, type AppleLyricsKind, type AppleSong } from './bridge';

export { lyricsRank, MANUAL_RANK } from '../shared/songSession';

export type AppleStatus = SongStatus;

export interface ControllerDeps extends SongDeps {
  /** The storefront of the page now open (`bg` in /bg/album/…), null on a page without one. */
  pageStorefront(): string | null;
}

/** How long Apple's own answer may take before LRCLIB is asked (the page side asks Apple itself after ~1.5 s). */
export const APPLE_WAIT_MS = 6000;

/**
 * Follows the song that is playing and decides which lyrics to show (docs/pc-reader.md 4.6.1, S3): Apple's own, else
 * LRCLIB's. It holds no browser API: the content script feeds it the page side's messages, so every decision here is
 * tested.
 */
export function createSongController(deps: ControllerDeps) {
  const session = createSongSession(deps);
  let song: AppleSong | null = null;
  let track: SongTrack | null = null;
  let askedLrclib = false;
  let timer: unknown = null;

  const stopTimer = () => {
    if (timer !== null) deps.clearTimeout(timer);
    timer = null;
  };

  async function askLrclib(): Promise<void> {
    if (askedLrclib || !song || !track) return;
    askedLrclib = true;
    const forSong = song;
    const of = track;
    const mem = await deps.memory.get(of.key);
    const query = { artist: mem.fix?.artist ?? forSong.artist, title: mem.fix?.title ?? forSong.title, durationMs: forSong.durationMs };
    if (!session.isOpen(of)) return;
    await session.find(of, [query], mem.offsetMs ?? 0, forSong.signedIn === false ? { kind: 'none', signedOut: true } : { kind: 'none' });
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
      askedLrclib = false;
      track = next ? { key: `${APPLE_MUSIC.id}:${next.songId}`, durationMs: next.durationMs, names: { title: next.title, artist: next.artist } } : null;
      const remembered = session.open(track);
      if (!next || !track) return deps.setStatus({ kind: 'idle' });
      const of = track;
      void remembered.then((mem) => {
        if (!session.isOpen(of)) return;
        session.offer(of, { artist: mem.fix?.artist ?? next.artist, title: mem.fix?.title ?? next.title });
        session.useKeptFile(of, mem, next);
      });
      const notice = storefrontNotice(next.accountStorefront, deps.pageStorefront());
      if (notice) return deps.setStatus({ kind: 'notice', message: notice });
      deps.setStatus({ kind: 'waiting' });
      timer = deps.setTimeout(() => {
        if (session.isOpen(of) && !session.hasLyrics()) void askLrclib();
      }, APPLE_WAIT_MS);
    },

    /** Apple's TTML for a song (the player's own request, or the page side's). Ignored for a song that isn't playing. */
    onLyrics(songId: string, kind: AppleLyricsKind, ttml: string): void {
      if (!song || !track || song.songId !== songId) return;
      try {
        const parsed = parseTtml(ttml);
        // Apple's lyrics without times: LRCLIB may have them synced.
        if (session.present(track, parsed, 'apple', lyricsRank('apple', parsed.timing, kind), song) && parsed.timing === 'None') void askLrclib();
      } catch (e) {
        if (!session.hasLyrics()) {
          deps.setStatus({ kind: 'error', message: e instanceof SubtitleError ? e.message : 'These lyrics could not be read.' });
          void askLrclib();
        }
      }
    },

    /** Apple has no synced lyrics for the song: LRCLIB now. */
    onNoLyrics(songId: string): void {
      if (!song || song.songId !== songId || session.hasLyrics()) return;
      stopTimer();
      void askLrclib();
    },

    current: () => song,
    dispose: stopTimer,
  };
}
