import { BRIDGE, isJapaneseCode, pickEnglish, pickJapanese, readToPage, videoIdOf, type FromPage, type YouTubeTrack } from './bridge';

/**
 * Runs in the page's own JavaScript (MAIN world, docs/pc-reader.md 6.6 option 1). It reads the captions the player
 * itself downloads (`/api/timedtext`, with the player's own token) and tells the content script; on request it
 * turns the Japanese track on through the player API. It changes nothing else, and it has no extension APIs.
 */

interface Player extends HTMLElement {
  getPlayerResponse?: () => {
    captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: RawTrack[] } };
    videoDetails?: { videoId?: string; title?: string; author?: string; lengthSeconds?: string; musicVideoType?: string };
    microformat?: { playerMicroformatRenderer?: { category?: string } };
  };
  loadModule?: (name: string) => void;
  unloadModule?: (name: string) => void;
  setOption?: (module: string, option: string, value: unknown) => void;
  getOption?: (module: string, option: string, args?: unknown) => unknown;
}

interface RawTrack {
  languageCode?: string;
  kind?: string;
  name?: { simpleText?: string; runs?: { text?: string }[] };
}

type Body = FromPage extends infer M ? (M extends FromPage ? Omit<M, 'bridge' | 'from'> : never) : never;

const post = (message: Body) => window.postMessage({ bridge: BRIDGE, from: 'page', ...message }, location.origin);

/** What was seen per video, sent again when the content script says hello (it starts after this script). */
const seen = new Map<string, FromPage[]>();

/** One message per kind, and per language for tracks: the Japanese and the English one are both kept. */
const language = (m: Body | FromPage) => (m.kind === 'timedtext' ? m.languageCode : '');

function remember(message: Body): void {
  const list = (seen.get(message.videoId) ?? []).filter((m) => m.kind !== message.kind || language(m) !== language(message));
  list.push({ bridge: BRIDGE, from: 'page', ...message } as FromPage);
  seen.set(message.videoId, list);
  if (seen.size > 5) seen.delete(seen.keys().next().value!);
  post(message);
}

function onTimedtext(url: string, text: string): void {
  if (!text) return;
  let params: URLSearchParams;
  try {
    params = new URL(url, location.origin).searchParams;
  } catch {
    return;
  }
  const videoId = params.get('v');
  const languageCode = params.get('lang');
  if (!videoId || !languageCode || params.get('fmt') !== 'json3') return;
  // Translated tracks (tlang) aren't the original text.
  if (params.get('tlang')) return;
  remember({ kind: 'timedtext', videoId, languageCode, asr: params.get('kind') === 'asr', text });
  // The whole track is here: on to the English one if there is one to fetch, else YouTube's captions go straight
  // back to what the learner had, so turning Japanese on never changes their CC preference (YouTube keeps the last
  // choice for every later video).
  if (before.has(videoId)) setTimeout(() => (isJapaneseCode(languageCode) && fetchEnglish(videoId) ? undefined : restoreCaptions(videoId)), 0);
}

/** How long the English track may take before captions are put back anyway. */
const ENGLISH_WAIT_MS = 6000;

const hasTrack = (videoId: string, track: YouTubeTrack) =>
  seen.get(videoId)?.some((m) => m.kind === 'timedtext' && m.languageCode === track.languageCode && m.asr === track.asr) ?? false;

/**
 * Turns the English track on for a moment (made by people only, pickEnglish), so the player downloads it and the
 * observer sees it; captions are put back when it arrives. False when there is none or it is already here.
 */
function fetchEnglish(videoId: string): boolean {
  const p = player();
  const en = p?.getPlayerResponse && p.setOption ? pickEnglish(tracksOf(p)) : null;
  if (!p || !en || hasTrack(videoId, en)) return false;
  if (!before.has(videoId)) {
    const current = p.getOption?.('captions', 'track') as { languageCode?: string } | undefined;
    before.set(videoId, current?.languageCode ? current : null);
  }
  p.setOption!('captions', 'track', { languageCode: en.languageCode, kind: '' });
  setTimeout(() => restoreCaptions(videoId), ENGLISH_WAIT_MS);
  return true;
}

function observeTimedtext(): void {
  const isCaptions = (url: string) => url.includes('/api/timedtext');
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest & { onigiUrl?: string }, ...args: unknown[]) {
    this.onigiUrl = String(args[1]);
    if (isCaptions(this.onigiUrl))
      this.addEventListener('load', () => {
        try {
          if (this.status === 200 && (this.responseType === '' || this.responseType === 'text')) onTimedtext(this.onigiUrl!, this.responseText);
        } catch {
          // Never let reading the request get in the page's way.
        }
      });
    return (open as (...a: unknown[]) => void).apply(this, args);
  } as typeof XMLHttpRequest.prototype.open;
  const fetchBefore = window.fetch;
  window.fetch = async function (this: unknown, ...args: Parameters<typeof fetch>) {
    const response = await fetchBefore.apply(this, args);
    try {
      const input = args[0];
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (isCaptions(url) && response.ok)
        void response
          .clone()
          .text()
          .then((text) => onTimedtext(url, text))
          .catch(() => undefined);
    } catch {
      // Never let reading the request get in the page's way.
    }
    return response;
  };
}

const player = () => document.getElementById('movie_player') as Player | null;

function tracksOf(p: Player): YouTubeTrack[] {
  const raw = p.getPlayerResponse?.()?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
  return raw
    .filter((t) => typeof t.languageCode === 'string')
    .map((t) => ({
      languageCode: t.languageCode!,
      asr: t.kind === 'asr',
      name: (t.name?.simpleText ?? t.name?.runs?.map((r) => r.text ?? '').join('') ?? '').slice(0, 200),
    }));
}

/**
 * What the captions were before the overlay turned Japanese on, per video: the track the learner had chosen, or
 * null when captions were off. Put back as soon as the track has arrived (and again if the overlay is turned off
 * first), so the overlay never leaves captions on by itself.
 */
const before = new Map<string, { languageCode?: string } | null>();

/** Turns the Japanese track on (people-made first). The player then downloads it, and the observer sees it. */
async function turnOnJapanese(videoId: string): Promise<void> {
  for (let waited = 0; waited < 15_000; waited += 250) {
    const p = player();
    if (videoIdOf(location.href) !== videoId) return;
    // During a navigation (a video opened from the home page or a search) the player still answers for the page
    // before, with its tracks or none: wait for this video's, as announceVideo does. Reading the old list here left
    // the video with no line, no transcript and no keys until the overlay was turned off and on.
    if (p?.getPlayerResponse && p.setOption && p.getPlayerResponse()?.videoDetails?.videoId === videoId) {
      const tracks = tracksOf(p);
      remember({ kind: 'tracks', videoId, tracks });
      const ja = pickJapanese(tracks);
      if (!ja) return;
      // Japanese already here (the learner's own CC): only the English one may still be missing.
      if (hasTrack(videoId, ja)) return void fetchEnglish(videoId);
      const current = p.getOption?.('captions', 'track') as { languageCode?: string } | undefined;
      if (!before.has(videoId)) before.set(videoId, current?.languageCode ? current : null);
      p.loadModule?.('captions');
      p.setOption('captions', 'track', { languageCode: ja.languageCode, kind: ja.asr ? 'asr' : '' });
      return;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** Tells the content script what the video is (title, channel, length, category), for the song lookup. */
async function announceVideo(videoId: string): Promise<void> {
  for (let waited = 0; waited < 15_000; waited += 250) {
    if (videoIdOf(location.href) !== videoId) return;
    const response = player()?.getPlayerResponse?.();
    const details = response?.videoDetails;
    // During a navigation the player still answers for the video before: wait for this one's.
    if (details?.videoId === videoId) {
      post({
        kind: 'video',
        videoId,
        title: (details.title ?? '').slice(0, 300),
        author: (details.author ?? '').slice(0, 300),
        lengthSeconds: Number(details.lengthSeconds) || 0,
        category: (response?.microformat?.playerMicroformatRenderer?.category ?? '').slice(0, 100),
        musicVideoType: (details.musicVideoType ?? '').slice(0, 100),
      });
      return;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
}

export function startPageSide(): void {
  console.info('[Onigi Reader] page side started');
  observeTimedtext();
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const message = readToPage(event.data);
    if (!message) return;
    if (message.kind === 'hello') {
      for (const m of seen.get(message.videoId) ?? []) window.postMessage(m, location.origin);
      void announceVideo(message.videoId);
    }
    if (message.kind === 'japanese') void turnOnJapanese(message.videoId);
    if (message.kind === 'restore') restoreCaptions(message.videoId);
  });
}

/** Puts YouTube's captions back as they were before the overlay turned Japanese on (off, or the learner's track). */
function restoreCaptions(videoId: string): void {
  const p = player();
  if (!p || !before.has(videoId)) return;
  const previous = before.get(videoId);
  before.delete(videoId);
  // An empty track is "captions off" as the CC button sets it, which YouTube also saves as the preference.
  p.setOption?.('captions', 'track', previous ?? {});
}
