import { MAX_FILE_CHARS } from '../../subtitles/types';
import type { VideoInfo } from './song';

/**
 * Messages between the MAIN-world script (the page's own JavaScript, which can see the player) and the content
 * script, over `window.postMessage` (docs/pc-reader.md 6.1, 10.3). The page can read and fake them, so they carry
 * no secrets, and what the content script receives is checked here: a faked message can at worst show wrong
 * subtitles, never write data.
 */
export const BRIDGE = 'onigi-reader:youtube';

export const YOUTUBE_MATCHES = ['*://www.youtube.com/*'];

export interface YouTubeTrack {
  languageCode: string;
  /** Auto-generated (ASR): no punctuation, more mistakes; never chosen over a track made by people. */
  asr: boolean;
  name: string;
}

export type FromPage =
  | { bridge: typeof BRIDGE; from: 'page'; kind: 'tracks'; videoId: string; tracks: YouTubeTrack[] }
  | { bridge: typeof BRIDGE; from: 'page'; kind: 'timedtext'; videoId: string; languageCode: string; asr: boolean; text: string }
  | ({ bridge: typeof BRIDGE; from: 'page'; kind: 'video'; videoId: string } & VideoInfo);

/**
 * `hello`: send again what was seen before the content script started. `japanese`: turn Japanese captions on.
 * `restore`: the overlay was turned off: put YouTube's captions back as they were before `japanese`.
 */
export type ToPage = { bridge: typeof BRIDGE; from: 'content'; kind: 'hello' | 'japanese' | 'restore'; videoId: string };

const VIDEO_ID = /^[\w-]{6,20}$/;
const LANGUAGE = /^[a-zA-Z]{2,3}(-[\w]{1,8})*$/;

const isTrack = (t: unknown): t is YouTubeTrack =>
  !!t &&
  typeof (t as YouTubeTrack).languageCode === 'string' &&
  LANGUAGE.test((t as YouTubeTrack).languageCode) &&
  typeof (t as YouTubeTrack).asr === 'boolean' &&
  typeof (t as YouTubeTrack).name === 'string' &&
  (t as YouTubeTrack).name.length <= 200;

/** A message from the page side, or null for anything else on the window (other scripts, fakes of the wrong shape). */
export function readFromPage(data: unknown): FromPage | null {
  const m = data as Partial<Record<string, unknown>> | null;
  if (!m || m.bridge !== BRIDGE || m.from !== 'page' || typeof m.videoId !== 'string' || !VIDEO_ID.test(m.videoId))
    return null;
  if (m.kind === 'tracks' && Array.isArray(m.tracks) && m.tracks.length <= 200 && m.tracks.every(isTrack))
    return m as FromPage;
  if (
    m.kind === 'timedtext' &&
    typeof m.languageCode === 'string' &&
    LANGUAGE.test(m.languageCode) &&
    typeof m.asr === 'boolean' &&
    typeof m.text === 'string' &&
    m.text.length <= MAX_FILE_CHARS
  )
    return m as FromPage;
  if (
    m.kind === 'video' &&
    [m.title, m.author, m.category, m.musicVideoType].every((v) => typeof v === 'string' && v.length <= 300) &&
    typeof m.lengthSeconds === 'number' &&
    Number.isFinite(m.lengthSeconds) &&
    m.lengthSeconds >= 0 &&
    m.lengthSeconds <= 24 * 3600
  )
    return m as FromPage;
  return null;
}

export function readToPage(data: unknown): ToPage | null {
  const m = data as Partial<ToPage> | null;
  if (!m || m.bridge !== BRIDGE || m.from !== 'content' || typeof m.videoId !== 'string') return null;
  return m.kind === 'hello' || m.kind === 'japanese' || m.kind === 'restore' ? (m as ToPage) : null;
}

/** The watch page's video id, from the URL. */
export function videoIdOf(href: string): string | null {
  try {
    const url = new URL(href);
    if (url.pathname !== '/watch') return null;
    const id = url.searchParams.get('v');
    return id && VIDEO_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

export const isJapaneseCode = (code: string) => code === 'ja' || code.startsWith('ja-');
export const isEnglishCode = (code: string) => code === 'en' || code.startsWith('en-');

/**
 * The English line's track: English made by people (en first, then en-GB, en-US …); never auto-generated English or
 * YouTube's machine translation, which wouldn't be this line's translation (pc-reader.md D6).
 */
export function pickEnglish(tracks: readonly YouTubeTrack[]): YouTubeTrack | null {
  const en = tracks.filter((t) => isEnglishCode(t.languageCode) && !t.asr);
  return en.find((t) => t.languageCode === 'en') ?? en[0] ?? null;
}

/** The track to show: Japanese made by people, else Japanese auto-generated, else none. */
export function pickJapanese(tracks: readonly YouTubeTrack[]): YouTubeTrack | null {
  const ja = tracks.filter((t) => t.languageCode === 'ja' || t.languageCode.startsWith('ja-'));
  return ja.find((t) => !t.asr) ?? ja[0] ?? null;
}
