import { MAX_FILE_CHARS } from '../../subtitles/types';
import { BRIDGE, pickEnglish, pickJapanese, readToPage, sameTrack, videoIdOf, type FromPage, type NetflixTrack } from './bridge';

/**
 * Runs in the page's own JavaScript (MAIN world, docs/pc-reader.md 4.1.1). It reads the track list and the subtitle
 * files' URLs from Netflix's player, downloads the Japanese and English files as the player would, and seeks, plays
 * and pauses through the player. It changes none of Netflix's requests and has no extension APIs. The URLs are signed:
 * never posted, logged or kept.
 */

interface RawTrack {
  trackId: string;
  bcp47: string | null;
  rawTrackType?: string;
  isNoneTrack?: boolean;
  isForcedNarrative?: boolean;
  isImageBased?: boolean;
}

interface Player {
  getMovieId(): number;
  getTimedTextTrackList(): RawTrack[];
  getTimedTextTrack(): RawTrack | null;
  setTimedTextTrack(track: RawTrack): Promise<unknown> | unknown;
  seek(ms: number): void;
  play(): void;
  pause(): void;
}

interface PlayerApp {
  getAPI(): { videoPlayer: { getAllPlayerSessionIds(): string[]; getVideoPlayerBySessionId(id: string): Player | null } };
  getState(): { videoPlayer?: { cadmiumPlayerRepository?: { playersById?: Record<string, unknown> } } };
}

const playerApp = () => (window as { netflix?: { appContext?: { state?: { playerApp?: PlayerApp } } } }).netflix?.appContext?.state?.playerApp ?? null;

/** The current playback session: the last one (the session id changes with each episode). */
function session(): { id: string; player: Player } | null {
  try {
    const videoPlayer = playerApp()?.getAPI().videoPlayer;
    const id = videoPlayer?.getAllPlayerSessionIds().at(-1);
    const player = id ? videoPlayer!.getVideoPlayerBySessionId(id) : null;
    return id && player ? { id, player } : null;
  } catch {
    return null;
  }
}

/** The player for this video, once it plays it (during a change of episode the old one still answers). */
function sessionFor(videoId: string) {
  const s = session();
  try {
    return s && String(s.player.getMovieId()) === videoId ? s : null;
  } catch {
    return null;
  }
}

const toTrack = (t: RawTrack): NetflixTrack => ({
  language: t.bcp47!,
  cc: t.rawTrackType === 'CLOSEDCAPTIONS',
  forced: t.isForcedNarrative === true,
  image: t.isImageBased === true,
});

const listed = (player: Player) => player.getTimedTextTrackList().filter((t) => !t.isNoneTrack && typeof t.bcp47 === 'string');

/**
 * A track's file URL from the session's state: objects with `type: 'timedtext'` and the track's id (the state also
 * holds the next episode's tracks, so only this session's are searched). Null until the player has been given it.
 */
function urlOf(sessionId: string, trackId: string): string | null {
  const root = playerApp()?.getState().videoPlayer?.cadmiumPlayerRepository?.playersById?.[sessionId];
  const seen = new WeakSet<object>();
  let found: string | null = null;
  const walk = (value: unknown, depth: number) => {
    if (found || !value || typeof value !== 'object' || depth > 20 || seen.has(value)) return;
    if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) return;
    seen.add(value);
    const o = value as { type?: unknown; trackId?: unknown; urls?: { url?: unknown }[] };
    if (o.type === 'timedtext' && o.trackId === trackId) {
      const url = Array.isArray(o.urls) ? o.urls.find((u) => typeof u?.url === 'string')?.url : undefined;
      if (typeof url === 'string') found = url;
      return;
    }
    for (const key of Object.keys(o)) {
      try {
        walk((o as Record<string, unknown>)[key], depth + 1);
      } catch {
        // A getter that throws: not ours to read.
      }
    }
  };
  walk(root, 0);
  return found;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A track's file. Its URL is there for the profile's languages; for another, the track is chosen for a moment so the
 * player is given one, and the learner's own track is put back straight after.
 */
async function download(s: { id: string; player: Player }, track: RawTrack): Promise<string | null> {
  let url = urlOf(s.id, track.trackId);
  if (!url) {
    const before = s.player.getTimedTextTrack();
    try {
      await s.player.setTimedTextTrack(track);
      for (let waited = 0; !url && waited < 8000; waited += 200) {
        await wait(200);
        url = urlOf(s.id, track.trackId);
      }
    } finally {
      if (before && before.trackId !== track.trackId) await s.player.setTimedTextTrack(before);
    }
  }
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const text = await response.text();
    return text.length <= MAX_FILE_CHARS ? text : null;
  } catch {
    return null;
  }
}

type Body = FromPage extends infer M ? (M extends FromPage ? Omit<M, 'bridge' | 'from'> : never) : never;

/** What was sent per video, sent again when the overlay is turned back on (no second download). */
const sent = new Map<string, FromPage[]>();

function post(message: Body): void {
  const full = { bridge: BRIDGE, from: 'page', ...message } as FromPage;
  const list = sent.get(message.videoId) ?? [];
  list.push(full);
  sent.set(message.videoId, list);
  if (sent.size > 3) sent.delete(sent.keys().next().value!);
  window.postMessage(full, location.origin);
}

const working = new Set<string>();

/** Finds the tracks of this video, then sends the Japanese file and the English one. */
async function sendJapanese(videoId: string): Promise<void> {
  const already = sent.get(videoId);
  if (already?.some((m) => m.kind === 'timedtext' || m.kind === 'tracks')) {
    for (const m of already) window.postMessage(m, location.origin);
    return;
  }
  if (working.has(videoId)) return;
  working.add(videoId);
  try {
    let s = sessionFor(videoId);
    for (let waited = 0; (!s || listed(s.player).length === 0) && waited < 20_000; waited += 250) {
      if (videoIdOf(location.href) !== videoId) return;
      await wait(250);
      s = sessionFor(videoId);
    }
    if (!s) return;
    const raw = listed(s.player);
    const tracks = raw.map(toTrack);
    post({ kind: 'tracks', videoId, tracks });
    announceTitle(videoId);
    for (const pick of [pickJapanese(tracks), pickEnglish(tracks)]) {
      const chosen = pick && raw.find((t) => sameTrack(toTrack(t), pick));
      if (!chosen) continue;
      const text = await download(s, chosen);
      if (text && videoIdOf(location.href) === videoId) post({ kind: 'timedtext', videoId, track: toTrack(chosen), text });
    }
  } finally {
    working.delete(videoId);
  }
}

interface Metadata {
  getTitle?(): unknown;
  isEpisodic?(): unknown;
  getEpisodeTitle?(): unknown;
  getEpisodeNumber?(): unknown;
  getSeason?(): { _season?: { seq?: unknown } } | undefined;
}

const count = (n: unknown) => (typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 10_000 ? n : null);

/** The show (or film) and the episode, from the player's metadata. */
function announceTitle(videoId: string): void {
  try {
    const api = playerApp()?.getAPI() as unknown as { getVideoMetadataByVideoId?(id: number): { getCurrentVideo?(): Metadata } | null };
    const video = api.getVideoMetadataByVideoId?.(Number(videoId))?.getCurrentVideo?.();
    const title = video?.getTitle?.();
    if (typeof title !== 'string') return;
    const episodic = video?.isEpisodic?.() === true;
    const episodeTitle = episodic ? video?.getEpisodeTitle?.() : '';
    post({
      kind: 'title',
      videoId,
      title: title.slice(0, 300),
      episodeTitle: typeof episodeTitle === 'string' ? episodeTitle.slice(0, 300) : '',
      season: episodic ? count(video?.getSeason?.()?._season?.seq) : null,
      episode: episodic ? count(video?.getEpisodeNumber?.()) : null,
    });
  } catch {
    // No title: the page's own title is used.
  }
}

export function startPageSide(): void {
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const message = readToPage(event.data);
    if (!message) return;
    if (message.kind === 'japanese') return void sendJapanese(message.videoId);
    const s = sessionFor(message.videoId);
    if (!s) return;
    if (message.kind === 'seek') s.player.seek(Math.round(message.ms));
    else if (message.kind === 'play') s.player.play();
    else if (message.kind === 'pause') s.player.pause();
  });
}
