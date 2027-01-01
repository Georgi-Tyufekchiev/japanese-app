import { post as postMessage, type Unmarked } from '../shared/messages';
import { observeResponses } from '../shared/pageSide';
import { APPLE_KIND_RANK, BRIDGE, lyricsOfResponse, readToPage, songOfItem, type AppleLyricsKind, type AppleSong, type FromPage } from './bridge';

/**
 * Runs in the page's own JavaScript (MAIN world, docs/pc-reader.md 4.6.1, 6.6). It sees the lyrics the player itself
 * downloads (a `fetch` hook, as for YouTube's captions), knows the song from `MusicKit.getInstance()` and can seek
 * and pause through it. It has no extension APIs and changes nothing else on the page.
 */

interface MusicKitInstance {
  nowPlayingItem?: unknown;
  storefrontCountryCode?: string;
  seekToTime?: (seconds: number) => Promise<unknown> | void;
  play?: () => Promise<unknown> | void;
  pause?: () => Promise<unknown> | void;
  addEventListener?: (name: string, listener: () => void) => void;
  isAuthorized?: boolean;
  api?: { music?: (path: string, query?: Record<string, string>) => Promise<unknown> };
}

const post = (message: Unmarked<FromPage>) => postMessage(BRIDGE, 'page', message);

const instance = (): MusicKitInstance | null => {
  try {
    return (window as unknown as { MusicKit?: { getInstance?: () => MusicKitInstance } }).MusicKit?.getInstance?.() ?? null;
  } catch {
    return null;
  }
};

const signedIn = (mk: MusicKitInstance | null) => (typeof mk?.isAuthorized === 'boolean' ? { signedIn: mk.isAuthorized } : {});

let song: AppleSong | null = null;
/** The richest lyrics seen per song (the player asks several times; Word beats Line, localizations beat none). */
const best = new Map<string, { lyrics: AppleLyricsKind; ttml: string }>();
/** Songs for which the page side already asked Apple itself, so a failed answer is not asked for again and again. */
const asked = new Set<string>();

function keep(songId: string, lyrics: AppleLyricsKind, ttml: string): void {
  const before = best.get(songId);
  if (before && APPLE_KIND_RANK[before.lyrics] >= APPLE_KIND_RANK[lyrics]) return;
  best.set(songId, { lyrics, ttml });
  if (best.size > 5) best.delete(best.keys().next().value!);
  post({ kind: 'lyrics', songId, lyrics, ttml });
}

/**
 * Asks Apple for the lyrics itself, through the player's own API, when the player has not (its lyrics pane closed
 * means it never asked). Word timing with romaji first, then without, then line timing.
 */
async function askApple(forSong: AppleSong): Promise<void> {
  const mk = instance();
  const storefront = mk?.storefrontCountryCode?.toLowerCase();
  if (!mk?.api?.music || !storefront) return post({ kind: 'nolyrics', songId: forSong.songId });
  const base = `/v1/catalog/${storefront}/songs/${forSong.songId}`;
  const attempts: [string, Record<string, string> | undefined][] = [
    [`${base}/syllable-lyrics`, { 'l[lyrics]': 'en-gb', 'l[script]': 'en-Latn', extend: 'ttmlLocalizations' }],
    [`${base}/syllable-lyrics`, undefined],
    [`${base}/lyrics`, undefined],
  ];
  for (const [path, query] of attempts) {
    if (song?.songId !== forSong.songId || best.has(forSong.songId)) return;
    try {
      const answer = await mk.api.music(path, query);
      // MusicKit wraps the response body in `data`; the body has its own `data` list.
      const wrapped = (answer as { data?: { data?: unknown } } | null)?.data;
      const found = lyricsOfResponse(path, Array.isArray(wrapped?.data) ? wrapped : answer);
      if (found) return keep(found.songId, found.lyrics, found.ttml);
    } catch {
      // No lyrics at this level (400, 404): the next one.
    }
  }
  if (!best.has(forSong.songId)) post({ kind: 'nolyrics', songId: forSong.songId });
}

/** The player's own request usually answers first; Apple is asked only when it has not after this long. */
const ASK_AFTER_MS = 1500;

function announce(): void {
  const mk = instance();
  const next = mk ? songOfItem(mk.nowPlayingItem, mk.storefrontCountryCode ?? null) : null;
  if (!next) {
    if (song) {
      song = null;
      post({ kind: 'idle' });
    }
    return;
  }
  const changed = next.songId !== song?.songId;
  song = next;
  if (!changed) return;
  post({ kind: 'song', ...next, ...signedIn(mk) });
  const have = best.get(next.songId);
  if (have) return post({ kind: 'lyrics', songId: next.songId, lyrics: have.lyrics, ttml: have.ttml });
  setTimeout(() => {
    if (song?.songId === next.songId && !best.has(next.songId) && !asked.has(next.songId)) {
      asked.add(next.songId);
      void askApple(next);
    }
  }, ASK_AFTER_MS);
}

/** MusicKit loads after the page starts: wait for it, then follow its events; the once-a-second check is the net (cheap while nothing changes). */
function followMusicKit(): void {
  let listening = false;
  setInterval(() => {
    const mk = instance();
    if (mk && !listening && mk.addEventListener) {
      listening = true;
      for (const name of ['nowPlayingItemDidChange', 'mediaItemDidChange', 'playbackStateDidChange']) {
        try {
          mk.addEventListener(name, announce);
        } catch {
          // An event this version doesn't have: the slow check covers it.
        }
      }
    }
    announce();
  }, 1000);
}

export function startPageSide(): void {
  console.info('[Onigi Reader] Apple Music page side started');
  observeResponses(
    (url) => /\/(syllable-)?lyrics(\?|$)/.test(url),
    (url, text) => {
      const found = lyricsOfResponse(url, JSON.parse(text) as unknown);
      if (found) keep(found.songId, found.lyrics, found.ttml);
    },
  );
  followMusicKit();
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const message = readToPage(event.data);
    if (!message) return;
    const mk = instance();
    if (message.kind === 'hello') {
      if (song) post({ kind: 'song', ...song, ...signedIn(mk) });
      const have = song && best.get(song.songId);
      if (song && have) post({ kind: 'lyrics', songId: song.songId, lyrics: have.lyrics, ttml: have.ttml });
    }
    if (message.kind === 'seek') void mk?.seekToTime?.(message.ms / 1000);
    if (message.kind === 'play') void mk?.play?.();
    if (message.kind === 'pause') void mk?.pause?.();
  });
}
