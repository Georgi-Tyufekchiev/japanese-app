import { MAX_FILE_CHARS } from '../../subtitles/types';
import { APPLE_MUSIC } from '../registry';
import { envelope, isText } from '../shared/messages';

/**
 * Messages between the MAIN-world script (the page's own JavaScript, which sees MusicKit and the player's requests)
 * and the content script, over `window.postMessage` (docs/pc-reader.md 4.6.1, 6.6, 10.3). The page can read and fake
 * them, so they carry no secrets, and what the content script receives is checked here: a faked message can at worst
 * show wrong lyrics, never write data.
 */
export const BRIDGE = 'onigi-reader:applemusic';

export const APPLE_MATCHES = APPLE_MUSIC.matches;

const SONG_ID = /^\d{1,20}$/;
const STOREFRONT = /^[a-z]{2}$/;
const TEXT_MAX = 300;

/** Which of Apple's answers a lyrics message holds: more detail ranks higher, and the richest one seen is kept. */
export type AppleLyricsKind = 'syllable-localized' | 'syllable' | 'lines';
export const APPLE_KIND_RANK: Record<AppleLyricsKind, number> = { lines: 1, syllable: 2, 'syllable-localized': 3 };

export interface AppleSong {
  /** The catalog song id (`playParams.catalogId`): what the lyrics endpoints take, and what a saved line points back to. */
  songId: string;
  title: string;
  artist: string;
  durationMs: number;
  /** The account's storefront (`MusicKit.storefrontCountryCode`), null while MusicKit has not said. */
  accountStorefront: string | null;
  /** False when MusicKit says the learner is not signed in (Apple then gives no lyrics). */
  signedIn?: boolean;
}

export type FromPage =
  | ({ bridge: typeof BRIDGE; from: 'page'; kind: 'song' } & AppleSong)
  | { bridge: typeof BRIDGE; from: 'page'; kind: 'idle' }
  | { bridge: typeof BRIDGE; from: 'page'; kind: 'lyrics'; songId: string; lyrics: AppleLyricsKind; ttml: string }
  /** Apple answered, but has no synced lyrics for the song (or the request failed): LRCLIB is next. */
  | { bridge: typeof BRIDGE; from: 'page'; kind: 'nolyrics'; songId: string };

export type Command = { kind: 'hello' | 'play' | 'pause' } | { kind: 'seek'; ms: number };
export type ToPage = { bridge: typeof BRIDGE; from: 'content' } & Command;

/** A message from the page side, or null for anything else on the window (other scripts, fakes of the wrong shape). */
export function readFromPage(data: unknown): FromPage | null {
  const m = envelope(data, BRIDGE, 'page');
  if (!m) return null;
  if (m.kind === 'idle') return m as FromPage;
  if (typeof m.songId !== 'string' || !SONG_ID.test(m.songId)) return null;
  if (m.kind === 'nolyrics') return m as FromPage;
  if (m.kind === 'lyrics')
    return (m.lyrics === 'syllable-localized' || m.lyrics === 'syllable' || m.lyrics === 'lines') &&
      typeof m.ttml === 'string' &&
      m.ttml.length > 0 &&
      m.ttml.length <= MAX_FILE_CHARS
      ? (m as FromPage)
      : null;
  if (
    m.kind === 'song' &&
    isText(m.title, TEXT_MAX) &&
    isText(m.artist, TEXT_MAX) &&
    (m.signedIn === undefined || typeof m.signedIn === 'boolean') &&
    typeof m.durationMs === 'number' &&
    Number.isFinite(m.durationMs) &&
    m.durationMs >= 0 &&
    m.durationMs <= 24 * 3600_000 &&
    (m.accountStorefront === null || (typeof m.accountStorefront === 'string' && STOREFRONT.test(m.accountStorefront)))
  )
    return m as FromPage;
  return null;
}

export function readToPage(data: unknown): ToPage | null {
  const m = envelope(data, BRIDGE, 'content');
  if (!m) return null;
  if (m.kind === 'hello' || m.kind === 'play' || m.kind === 'pause') return m as ToPage;
  if (m.kind === 'seek' && typeof m.ms === 'number' && Number.isFinite(m.ms) && m.ms >= 0 && m.ms <= 24 * 3600_000) return m as ToPage;
  return null;
}

/** The storefront in a music.apple.com path (`/bg/album/…`), null on a page without one. */
export function pageStorefront(pathname: string): string | null {
  const first = pathname.split('/')[1] ?? '';
  return STOREFRONT.test(first) ? first : null;
}

/**
 * Apple plays only 90-second previews, and every lyrics request fails, on a storefront other than the account's
 * (spike S-AM): say so, with the page to open instead. Null when they match or one is unknown.
 */
export function storefrontNotice(account: string | null, page: string | null): string | null {
  if (!account || !page || account === page) return null;
  return `This is Apple Music's ${page.toUpperCase()} store, but your account is ${account.toUpperCase()}: Apple plays only previews and has no lyrics here. Open music.apple.com/${account}.`;
}

/** What MusicKit's `nowPlayingItem` gives, as a song; null for anything that isn't a catalog song with an id and a title. */
export function songOfItem(item: unknown, accountStorefront: string | null): AppleSong | null {
  const i = item as { id?: unknown; title?: unknown; artistName?: unknown; playbackDuration?: unknown; playParams?: { catalogId?: unknown } } | null;
  if (!i) return null;
  const catalog = i.playParams?.catalogId ?? i.id;
  const songId = typeof catalog === 'string' ? catalog : typeof catalog === 'number' ? String(catalog) : '';
  if (!SONG_ID.test(songId) || typeof i.title !== 'string' || !i.title.trim()) return null;
  return {
    songId,
    title: i.title.trim().slice(0, TEXT_MAX),
    artist: typeof i.artistName === 'string' ? i.artistName.trim().slice(0, TEXT_MAX) : '',
    durationMs: typeof i.playbackDuration === 'number' && Number.isFinite(i.playbackDuration) ? Math.max(0, Math.round(i.playbackDuration)) : 0,
    accountStorefront: accountStorefront && STOREFRONT.test(accountStorefront.toLowerCase()) ? accountStorefront.toLowerCase() : null,
  };
}

const LYRICS_PATH = /^\/v1\/catalog\/[a-z]{2}\/songs\/(\d{1,20})\/(syllable-lyrics|lyrics)\/?$/;

/**
 * A lyrics answer of the player's own amp-api request (spike S-AM): `…/syllable-lyrics` (word timing, with
 * `ttmlLocalizations` when romaji was asked for) or `…/lyrics` (line timing). Null for any other request or shape.
 */
export function lyricsOfResponse(url: string, body: unknown): { songId: string; lyrics: AppleLyricsKind; ttml: string } | null {
  let parsed: URL;
  try {
    parsed = new URL(url, 'https://amp-api.music.apple.com');
  } catch {
    return null;
  }
  if (!(parsed.hostname === 'apple.com' || parsed.hostname.endsWith('.apple.com'))) return null;
  const path = LYRICS_PATH.exec(parsed.pathname);
  if (!path) return null;
  const attributes = (body as { data?: { attributes?: Record<string, unknown> }[] } | null)?.data?.[0]?.attributes;
  if (!attributes) return null;
  const localized = attributes.ttmlLocalizations;
  const plain = attributes.ttml;
  const syllable = path[2] === 'syllable-lyrics';
  const pick = (value: unknown): string | null => (typeof value === 'string' && value.length > 0 && value.length <= MAX_FILE_CHARS ? value : null);
  const loc = pick(localized);
  const ttml = pick(plain);
  if (syllable && loc) return { songId: path[1], lyrics: 'syllable-localized', ttml: loc };
  if (!ttml) return null;
  return { songId: path[1], lyrics: syllable ? 'syllable' : 'lines', ttml };
}
