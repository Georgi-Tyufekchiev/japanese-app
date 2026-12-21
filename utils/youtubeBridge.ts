import { isYouTubeId } from './youtubeId';

/**
 * The YouTube IFrame API page that `components/songs/YouTubePlayer.tsx` shows in a web view, the messages it posts
 * back, and the JS strings the app injects as commands. Pure: the component only moves strings across.
 */

/** How the page is given an origin. YouTube can refuse an embed with no proper origin or referrer (errors 152/153). */
export type EmbedStrategy = 'html-youtube' | 'html-local' | 'nocookie';

export const EMBED_STRATEGIES: readonly EmbedStrategy[] = ['html-youtube', 'html-local', 'nocookie'];

/** The strategy the screens use; change it here after the learner's test on the phone. */
export const DEFAULT_EMBED_STRATEGY: EmbedStrategy = 'html-youtube';

export interface EmbedConfig {
  /** The web view's `source.baseUrl`: the page's address, so the embed sees a real referrer. */
  baseUrl: string;
  /** The `origin` player variable. */
  origin: string;
  /** The IFrame API script's host and the player's `host` option. */
  apiHost: string;
}

export function embedConfig(strategy: EmbedStrategy): EmbedConfig {
  switch (strategy) {
    case 'html-local':
      return { baseUrl: 'https://localhost', origin: 'https://localhost', apiHost: 'https://www.youtube.com' };
    case 'nocookie':
      return {
        baseUrl: 'https://www.youtube-nocookie.com',
        origin: 'https://www.youtube-nocookie.com',
        apiHost: 'https://www.youtube-nocookie.com',
      };
    case 'html-youtube':
      return { baseUrl: 'https://www.youtube.com', origin: 'https://www.youtube.com', apiHost: 'https://www.youtube.com' };
  }
}

/** The page polls the player's time this often while it plays. */
export const TIME_POLL_MS = 250;
/** Sound starts quiet. */
export const START_VOLUME = 20;

/** Error codes the page itself invents (YouTube's own are 2, 5, 100, 101, 150, 152, 153). */
export const ERROR_API_LOAD = -1;
export const ERROR_WEBVIEW_LOAD = -2;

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
  | { type: 'error'; code: number }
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
      return typeof m.code === 'number' && Number.isFinite(m.code) ? { type: 'error', code: m.code } : null;
    case 'duration':
      return typeof m.sec === 'number' && Number.isFinite(m.sec) && m.sec >= 0 ? { type: 'duration', sec: m.sec } : null;
    default:
      return null;
  }
}

// ---- commands to the page --------------------------------------------------

/** A string literal safe inside a `<script>` or an injected statement. */
function jsString(value: string): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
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
  strategy: EmbedStrategy;
  /** Volume set on ready; null leaves YouTube's own. Default `START_VOLUME`. */
  startVolume?: number | null;
}

/** The IFrame API page for one video. The id is validated; everything else comes from `embedConfig`. */
export function buildPlayerHtml({ videoId, strategy, startVolume = START_VOLUME }: PlayerPageOptions): string {
  const id = jsString(assertId(videoId));
  const cfg = embedConfig(strategy);
  const volume = startVolume == null ? 'null' : String(Math.max(0, Math.min(100, Math.round(startVolume))));
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>html,body{margin:0;padding:0;height:100%;background:#000;overflow:hidden}#player{position:absolute;inset:0;width:100%;height:100%}</style>
</head><body><div id="player"></div>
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
    setVolume: function (n) { run(function () { yt.setVolume(n); }); }
  };
  window.onYouTubeIframeAPIReady = function () {
    yt = new YT.Player('player', {
      videoId: ${id},
      host: ${jsString(cfg.apiHost)},
      width: '100%',
      height: '100%',
      playerVars: { controls: 0, playsinline: 1, rel: 0, modestbranding: 1, enablejsapi: 1, origin: ${jsString(cfg.origin)} },
      events: {
        onReady: function () {
          ready = true;
          if (startVolume !== null) { try { yt.setVolume(startVolume); } catch (e) {} }
          post({ t: 'ready' });
          postDuration();
          while (queue.length) { try { queue.shift()(); } catch (e) {} }
        },
        onStateChange: function (e) {
          state = e.data;
          post({ t: 'state', s: state });
          postDuration();
          if (state === 1) { postTime(); startPolling(); } else { stopPolling(); postTime(); }
        },
        onError: function (e) { post({ t: 'error', code: e.data }); }
      }
    });
  };
  var s = document.createElement('script');
  s.src = ${jsString(`${cfg.apiHost}/iframe_api`)};
  s.async = true;
  s.onerror = function () { post({ t: 'error', code: ${ERROR_API_LOAD} }); };
  document.head.appendChild(s);
})();
</script></body></html>`;
}
