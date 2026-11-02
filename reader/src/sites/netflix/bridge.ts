import { MAX_FILE_CHARS } from '../../subtitles/types';

/**
 * Messages between the MAIN-world script (which can see Netflix's player) and the content script, over
 * `window.postMessage` (docs/pc-reader.md 4.1.1, 10.3). The page can read and fake them, so they carry no secrets
 * (never a track's signed URL), and what the content script receives is checked here.
 */
export const BRIDGE = 'onigi-reader:netflix';

export const NETFLIX_MATCHES = ['*://www.netflix.com/*'];

export interface NetflixTrack {
  language: string;
  /** Closed captions (speaker labels and sounds) rather than plain subtitles. */
  cc: boolean;
  /** Signs and songs only: never the line's track. */
  forced: boolean;
  /** Pictures of text: nothing to read. */
  image: boolean;
}

/** What the episode is, for "Save to…" and Stats. */
export interface NetflixTitle {
  title: string;
  /** The episode's own title, when it is one. */
  episodeTitle: string;
  season: number | null;
  episode: number | null;
}

export type FromPage =
  | { bridge: typeof BRIDGE; from: 'page'; kind: 'tracks'; videoId: string; tracks: NetflixTrack[] }
  | { bridge: typeof BRIDGE; from: 'page'; kind: 'timedtext'; videoId: string; track: NetflixTrack; text: string }
  | ({ bridge: typeof BRIDGE; from: 'page'; kind: 'title'; videoId: string } & NetflixTitle);

/**
 * `japanese`: find the Japanese track (and the English one) and send them, or send them again. `seek` / `play` /
 * `pause`: through the player, since writing the video's time breaks Netflix's playback.
 */
export type ToPage =
  | { bridge: typeof BRIDGE; from: 'content'; kind: 'japanese' | 'play' | 'pause'; videoId: string }
  | { bridge: typeof BRIDGE; from: 'content'; kind: 'seek'; videoId: string; ms: number };

const VIDEO_ID = /^\d{1,12}$/;
const LANGUAGE = /^[a-zA-Z]{2,3}(-[\w]{1,8})*$/;

const isTrack = (t: unknown): t is NetflixTrack =>
  !!t &&
  typeof (t as NetflixTrack).language === 'string' &&
  LANGUAGE.test((t as NetflixTrack).language) &&
  typeof (t as NetflixTrack).cc === 'boolean' &&
  typeof (t as NetflixTrack).forced === 'boolean' &&
  typeof (t as NetflixTrack).image === 'boolean';

const isCount = (n: unknown) => n === null || (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 10_000);

/** A message from the page side, or null for anything else on the window (other scripts, fakes of the wrong shape). */
export function readFromPage(data: unknown): FromPage | null {
  const m = data as Partial<Record<string, unknown>> | null;
  if (!m || m.bridge !== BRIDGE || m.from !== 'page' || typeof m.videoId !== 'string' || !VIDEO_ID.test(m.videoId))
    return null;
  if (m.kind === 'tracks' && Array.isArray(m.tracks) && m.tracks.length <= 200 && m.tracks.every(isTrack)) return m as FromPage;
  if (m.kind === 'timedtext' && isTrack(m.track) && typeof m.text === 'string' && m.text.length <= MAX_FILE_CHARS) return m as FromPage;
  if (
    m.kind === 'title' &&
    [m.title, m.episodeTitle].every((v) => typeof v === 'string' && v.length <= 300) &&
    isCount(m.season) &&
    isCount(m.episode)
  )
    return m as FromPage;
  return null;
}

export function readToPage(data: unknown): ToPage | null {
  const m = data as Partial<Record<string, unknown>> | null;
  if (!m || m.bridge !== BRIDGE || m.from !== 'content' || typeof m.videoId !== 'string') return null;
  if (m.kind === 'seek') return typeof m.ms === 'number' && Number.isFinite(m.ms) && m.ms >= 0 ? (m as ToPage) : null;
  return m.kind === 'japanese' || m.kind === 'play' || m.kind === 'pause' ? (m as ToPage) : null;
}

/** The episode or film id, from a `/watch/<id>` URL. */
export function videoIdOf(href: string): string | null {
  try {
    const id = /^\/watch\/(\d+)/.exec(new URL(href).pathname)?.[1];
    return id && VIDEO_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

export const isJapanese = (t: NetflixTrack) => t.language === 'ja' || t.language.startsWith('ja-');
export const isEnglish = (t: NetflixTrack) => t.language === 'en' || t.language.startsWith('en-');

/**
 * The track to show: Japanese text, plain subtitles before closed captions; never a forced one. Null when there is
 * none to read (`imageOnly` tells the learner why).
 */
export function pickJapanese(tracks: readonly NetflixTrack[]): NetflixTrack | null {
  const ja = tracks.filter((t) => isJapanese(t) && !t.forced && !t.image);
  return ja.find((t) => !t.cc) ?? ja[0] ?? null;
}

/** The title has Japanese subtitles, but only as pictures. */
export const imageOnly = (tracks: readonly NetflixTrack[]) => !pickJapanese(tracks) && tracks.some((t) => isJapanese(t) && t.image);

/** The English line's track: plain English subtitles, else English captions; never the forced signs-only track. */
export function pickEnglish(tracks: readonly NetflixTrack[]): NetflixTrack | null {
  const en = tracks.filter((t) => isEnglish(t) && !t.forced && !t.image);
  return en.find((t) => !t.cc && t.language === 'en') ?? en.find((t) => !t.cc) ?? en[0] ?? null;
}

/** "Save to…" and Stats: a series is the show, its episode the title; a film is both. */
export function describeTitle(t: NetflixTitle): { title: string; show: string } {
  const number = t.episode !== null ? `${t.season !== null ? `S${t.season} ` : ''}E${t.episode}` : '';
  const episode = [number, t.episodeTitle].filter(Boolean).join(' ');
  return { title: (episode ? `${t.title} · ${episode}` : t.title).slice(0, 200), show: t.title.slice(0, 60) };
}

export const sameTrack =(a: NetflixTrack, b: NetflixTrack) => a.language === b.language && a.cc === b.cc && a.forced === b.forced && a.image === b.image;
