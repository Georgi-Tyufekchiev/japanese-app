import { isYouTubeId } from './youtubeId';
import {
  APP_ORIGIN,
  APP_REFERER,
  appRefererUrl,
  buildTopPageScript,
  embedTopUrl,
  HOSTED_PLAYER_URL,
  hostedPlayerUrl,
  SAFARI_USER_AGENT,
  watchMobileUrl,
} from './youtubeTopPage';

/**
 * The YouTube IFrame API page that `components/songs/YouTubePlayer.tsx` shows in a web view, the messages it posts
 * back, and the JS strings the app injects as commands. Pure: the component only moves strings across.
 */

/** How the page is given an origin. YouTube can refuse an embed with no proper origin or referrer (errors 152/153). */
export type HtmlEmbedStrategy = 'html-local' | 'html-app' | 'html-youtube' | 'nocookie';

/**
 * The first four load our own HTML holding the IFrame API player (`html-local` plays on the learner's phone;
 * `html-youtube` gets 152-4 and `nocookie` a black screen there; `html-app` uses the app's own https origin and an
 * iframe we create). The others load a page as the top-level page, so there is no embedder to refuse: `app-referer`
 * (youtube.com/embed sent with a Referer made from the app id, YouTube's guidance for apps), `embed-top`
 * (youtube.com/embed), `watch-mobile` (m.youtube.com/watch, what Safari plays) and `hosted` (our `player/index.html`
 * on a real https origin, once `HOSTED_PLAYER_URL` is set).
 */
export type EmbedStrategy = HtmlEmbedStrategy | 'app-referer' | 'embed-top' | 'watch-mobile' | 'hosted';

export const EMBED_STRATEGIES: readonly EmbedStrategy[] = [
  'html-local',
  'app-referer',
  'html-app',
  'html-youtube',
  'nocookie',
  'embed-top',
  'watch-mobile',
  'hosted',
];

/** The strategies that can be chosen now: `hosted` only once its page has an address. */
export function availableStrategies(hostedUrl: string = HOSTED_PLAYER_URL): readonly EmbedStrategy[] {
  return EMBED_STRATEGIES.filter((s) => s !== 'hosted' || hostedUrl !== '');
}

/** A stored value read back: a known, available strategy, else null. */
export function parseEmbedStrategy(value: unknown, hostedUrl: string = HOSTED_PLAYER_URL): EmbedStrategy | null {
  return availableStrategies(hostedUrl).find((s) => s === value) ?? null;
}

/** The strategy the screens use until the learner picks another in the Video test: the one that played on their phone. */
export const DEFAULT_EMBED_STRATEGY: EmbedStrategy = 'html-local';

export interface EmbedConfig {
  /** The web view's `source.baseUrl`: the page's address, so the embed sees a real referrer. */
  baseUrl: string;
  /** The `origin` player variable. */
  origin: string;
  /** The IFrame API script's host and the player's `host` option. */
  apiHost: string;
}

export function embedConfig(strategy: HtmlEmbedStrategy): EmbedConfig {
  switch (strategy) {
    case 'html-app':
      return {
        baseUrl: APP_REFERER,
        origin: APP_ORIGIN,
        apiHost: 'https://www.youtube.com',
      };
    case 'html-local':
      return {
        baseUrl: 'https://localhost',
        origin: 'https://localhost',
        apiHost: 'https://www.youtube.com',
      };
    case 'nocookie':
      return {
        baseUrl: 'https://www.youtube-nocookie.com',
        origin: 'https://www.youtube-nocookie.com',
        apiHost: 'https://www.youtube-nocookie.com',
      };
    case 'html-youtube':
      return {
        baseUrl: 'https://www.youtube.com',
        origin: 'https://www.youtube.com',
        apiHost: 'https://www.youtube.com',
      };
  }
}

/** The page polls the player's time this often while it plays. */
export const TIME_POLL_MS = 250;
/** Sound starts quiet. */
export const START_VOLUME = 20;

/**
 * Error codes the page itself invents (YouTube's own are 2, 5, 100, 101, 150, 152, 153). -1: the API script was
 * blocked, or a top-level page showed an error text; -2: the web view failed to load, or the player was never ready
 * within `READY_TIMEOUT_MS`.
 */
export const ERROR_API_LOAD = -1;
export const ERROR_WEBVIEW_LOAD = -2;
/** The IFrame pages post `-2` / "no ready" when the player is not ready after this long. */
export const READY_TIMEOUT_MS = 15000; // mobile data can be slow: a late player is not a failed one

/** YouTube's player states. */
export type PlayerState = 'unstarted' | 'ended' | 'playing' | 'paused' | 'buffering' | 'cued';

const STATE_NAMES: Record<number, PlayerState> = {
  [-1]: 'unstarted',
  0: 'ended',
  1: 'playing',
  2: 'paused',
  3: 'buffering',
  5: 'cued',
};

export function playerStateName(code: number): PlayerState | null {
  return STATE_NAMES[code] ?? null;
}

// ---- messages from the page ------------------------------------------------

export type BridgeMessage =
  | { type: 'ready' }
  | { type: 'time'; ms: number }
  | { type: 'state'; state: PlayerState; code: number }
  | { type: 'error'; code: number; text?: string }
  | { type: 'duration'; sec: number };

/** One message the page posted (a JSON string), or null when it is not one of ours. */
export function parseBridgeMessage(raw: unknown): BridgeMessage | null {
  if (typeof raw !== 'string') return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const m = data as Record<string, unknown>;
  switch (m.t) {
    case 'ready':
      return { type: 'ready' };
    case 'time':
      return typeof m.ms === 'number' && Number.isFinite(m.ms) ? { type: 'time', ms: Math.max(0, Math.round(m.ms)) } : null;
    case 'state': {
      if (typeof m.s !== 'number') return null;
      const state = playerStateName(m.s);
      return state ? { type: 'state', state, code: m.s } : null;
    }
    case 'error':
      if (typeof m.code !== 'number' || !Number.isFinite(m.code)) return null;
      return typeof m.text === 'string' && m.text !== ''
        ? { type: 'error', code: m.code, text: m.text.slice(0, 200) }
        : { type: 'error', code: m.code };
    case 'duration':
      return typeof m.sec === 'number' && Number.isFinite(m.sec) && m.sec >= 0 ? { type: 'duration', sec: m.sec } : null;
    default:
      return null;
  }
}

// ---- commands to the page --------------------------------------------------

/** A string literal safe inside a `<script>` or an injected statement. */
function jsString(value: string): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function assertId(id: string): string {
  if (!isYouTubeId(id)) throw new Error('Not a YouTube video id');
  return id;
}

function seconds(sec: number): number {
  return Number.isFinite(sec) && sec > 0 ? Math.round(sec * 1000) / 1000 : 0;
}

/** Every command ends in `true;` so `injectJavaScript` has a value to return. */
function command(call: string): string {
  return `window.kp&&window.kp.${call};true;`;
}

export const youtubeCommands = {
  /** Load a video without playing it. */
  cue: (id: string, startSec = 0) => command(`cue(${jsString(assertId(id))},${seconds(startSec)})`),
  /** Load a video and play it. */
  load: (id: string, startSec = 0) => command(`load(${jsString(assertId(id))},${seconds(startSec)})`),
  seek: (sec: number) => command(`seek(${seconds(sec)})`),
  play: () => command('play()'),
  pause: () => command('pause()'),
  mute: () => command('mute()'),
  unmute: () => command('unmute()'),
  setVolume: (n: number) => command(`setVolume(${Math.max(0, Math.min(100, Math.round(Number.isFinite(n) ? n : 0)))})`),
};

// ---- the page --------------------------------------------------------------

export interface PlayerPageOptions {
  videoId: string;
  strategy: HtmlEmbedStrategy;
  /** Volume set on ready; null leaves YouTube's own. Default `START_VOLUME`. */
  startVolume?: number | null;
  startSec?: number;
  /** The page is silent for good, so it may play beside another one that has the sound. Default false. */
  muted?: boolean;
}

/** The IFrame API page for one video. The id is validated; everything else comes from `embedConfig`. */
export function buildPlayerHtml({ videoId, strategy, startVolume = START_VOLUME, startSec = 0, muted = false }: PlayerPageOptions): string {
  const id = jsString(assertId(videoId));
  const cfg = embedConfig(strategy);
  const own = strategy === 'html-app';
  const start = Number.isFinite(startSec) && startSec > 0 ? Math.floor(startSec) : 0;
  const iframeSrc = `${cfg.apiHost}/embed/${videoId}?enablejsapi=1&playsinline=1&controls=0&rel=0&modestbranding=1&cc_load_policy=0&iv_load_policy=3&fs=0&disablekb=1&origin=${encodeURIComponent(cfg.origin)}&start=${start}${muted ? '&mute=1' : ''}`;
  const volume = startVolume == null ? 'null' : String(Math.max(0, Math.min(100, Math.round(startVolume))));
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">${own ? '\n<meta name="referrer" content="strict-origin-when-cross-origin">' : ''}
<style>html,body{margin:0;padding:0;height:100%;background:#000;overflow:hidden}#player,#yt{position:absolute;inset:0;width:100%;height:100%;border:0}</style>
</head><body>${own ? `<iframe id="yt" src="${iframeSrc}" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media"></iframe>` : '<div id="player"></div>'}
<script>
(function () {
  var yt = null, ready = false, state = -2, lastDuration = -1, timer = null, queue = [], startVolume = ${volume};
  function post(o) {
    try { window.ReactNativeWebView.postMessage(JSON.stringify(o)); } catch (e) {}
  }
  function now() {
    var t = 0;
    try { t = yt.getCurrentTime(); } catch (e) {}
    return isFinite(t) ? t : 0;
  }
  function postTime() { post({ t: 'time', ms: Math.round(now() * 1000) }); }
  function postDuration() {
    var d = 0;
    try { d = yt.getDuration(); } catch (e) {}
    if (isFinite(d) && d > 0 && d !== lastDuration) { lastDuration = d; post({ t: 'duration', sec: d }); }
  }
  function startPolling() { if (!timer) timer = setInterval(postTime, ${TIME_POLL_MS}); }
  function stopPolling() { if (timer) { clearInterval(timer); timer = null; } }
  function run(fn) { if (ready) { try { fn(); } catch (e) {} } else queue.push(fn); }
  window.kp = {
    cue: function (id, s) { run(function () { yt.cueVideoById({ videoId: id, startSeconds: s }); }); },
    load: function (id, s) { run(function () { yt.loadVideoById({ videoId: id, startSeconds: s }); }); },
    seek: function (s) { run(function () { yt.seekTo(s, true); postTime(); }); },
    play: function () { run(function () { yt.playVideo(); }); },
    pause: function () { run(function () { yt.pauseVideo(); }); },
    mute: function () { run(function () { yt.mute(); }); },
    unmute: function () { run(function () { yt.unMute(); }); },
    setVolume: function (n) { run(function () { yt.setVolume(n); }); },
    volume: function (n) { run(function () { yt.setVolume(n); }); }
  };
  window.onYouTubeIframeAPIReady = function () {
    yt = new YT.Player(${own ? "'yt'" : "'player'"}, {${
      own
        ? ''
        : `
      videoId: ${id},
      host: ${jsString(cfg.apiHost)},
      width: '100%',
      height: '100%',
      playerVars: { controls: 0, playsinline: 1, rel: 0, modestbranding: 1, cc_load_policy: 0, iv_load_policy: 3, fs: 0, disablekb: 1, enablejsapi: 1, ${muted ? 'mute: 1, ' : ''}origin: ${jsString(cfg.origin)} },`
    }
      events: {
        onReady: function () {
          ready = true;${muted ? '\n          try { yt.mute(); } catch (e) {}' : ''}
          if (startVolume !== null) { try { yt.setVolume(startVolume); } catch (e) {} }
          post({ t: 'ready' });
          postDuration();
          while (queue.length) { try { queue.shift()(); } catch (e) {} }
        },
        onStateChange: function (e) {
          state = e.data;
          post({ t: 'state', s: state });
          postDuration();
          // A channel's own captions can be on by default (cc_load_policy=0 does not stop them): the line is ours to show.
          if (state === 1) { try { yt.unloadModule('captions'); yt.unloadModule('cc'); } catch (e) {} }
          if (state === 1) { postTime(); startPolling(); } else { stopPolling(); postTime(); }
        },
        onError: function (e) { post({ t: 'error', code: e.data, text: 'player error' }); }
      }
    });
  };
  var s = document.createElement('script');
  s.src = ${jsString(`${cfg.apiHost}/iframe_api`)};
  s.async = true;
  s.onerror = function () { post({ t: 'error', code: ${ERROR_API_LOAD}, text: 'api script blocked' }); };
  document.head.appendChild(s);
  setTimeout(function () { if (!ready) post({ t: 'error', code: ${ERROR_WEBVIEW_LOAD}, text: 'no ready' }); }, ${READY_TIMEOUT_MS});
})();
</script></body></html>`;
}

// ---- what the web view loads -----------------------------------------------

export interface PlayerSourceOptions {
  videoId: string;
  strategy: EmbedStrategy;
  startVolume?: number | null;
  startSec?: number;
  /** `app-referer` only: start playing (the page's `autoplay=1`), for `load`. */
  autoplay?: boolean;
  hostedUrl?: string;
  /** The strategies with our own page only: silent for good. */
  muted?: boolean;
}

export type PlayerSource = { html: string; baseUrl: string } | { uri: string; headers?: Record<string, string> };

export interface PlayerLoad {
  source: PlayerSource;
  /** Injected after the page loads (and before, see `injectedJavaScriptBeforeContentLoaded`); top-level strategies. */
  script?: string;
  userAgent?: string;
}

/** The source (and for the top-level strategies the injected `kp` and the Safari user agent) for one strategy. */
export function buildPlayerLoad({
  videoId,
  strategy,
  startVolume = START_VOLUME,
  startSec = 0,
  autoplay = false,
  hostedUrl = HOSTED_PLAYER_URL,
  muted = false,
}: PlayerSourceOptions): PlayerLoad {
  switch (strategy) {
    case 'app-referer':
      return {
        source: {
          uri: appRefererUrl(videoId, startSec, autoplay),
          headers: { Referer: APP_REFERER },
        },
        script: buildTopPageScript({ kind: 'app-referer', startVolume }),
        userAgent: SAFARI_USER_AGENT,
      };
    case 'embed-top':
      return {
        source: { uri: embedTopUrl(videoId, startSec) },
        script: buildTopPageScript({ kind: 'embed-top', startVolume }),
        userAgent: SAFARI_USER_AGENT,
      };
    case 'watch-mobile':
      return {
        source: { uri: watchMobileUrl(videoId, startSec) },
        script: buildTopPageScript({ kind: 'watch-mobile', startVolume }),
        userAgent: SAFARI_USER_AGENT,
      };
    case 'hosted':
      return {
        source: {
          uri: hostedPlayerUrl(hostedUrl, videoId, startSec, startVolume ?? START_VOLUME),
        },
      };
    default:
      return {
        source: {
          html: buildPlayerHtml({ videoId, strategy, startVolume, startSec, muted }),
          baseUrl: embedConfig(strategy).baseUrl,
        },
      };
  }
}
