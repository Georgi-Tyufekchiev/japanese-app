import { isYouTubeId } from './youtubeId';

/**
 * Strategies that load a YouTube page as the web view's top-level page instead of our own HTML holding an iframe:
 * `embed-top` (youtube.com/embed/<id>), `watch-mobile` (m.youtube.com/watch) and `hosted` (a page of ours on a real
 * https origin). The app injects a `window.kp` over the page's `<video>` that speaks the same bridge as the IFrame
 * page (`utils/youtubeBridge.ts`). Pure: builds strings only.
 */

/** Where the `hosted` strategy's page (`player/index.html`) is served. Empty = not published, the strategy is hidden. */
export const HOSTED_PLAYER_URL = '';

/** The injected script's time poll; the IFrame page's `TIME_POLL_MS` is the same number (a test holds them together). */
export const TOP_POLL_MS = 250;

/** What mobile Safari sends, so YouTube does not treat the web view as an unknown embedder. Top-level strategies only. */
export const SAFARI_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

/** The app's own https identity: the Referer / origin YouTube is given for the embed (its guidance for apps). The bundle id. */
export const APP_ORIGIN = 'https://com.personal.kanjiapp';
export const APP_REFERER = `${APP_ORIGIN}/`;

function assertId(id: string): string {
  if (!isYouTubeId(id)) throw new Error('Not a YouTube video id');
  return id;
}

function whole(sec: number): number {
  return Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
}

export function embedTopUrl(id: string, startSec = 0, autoplay = false): string {
  const params = `playsinline=1&enablejsapi=1&controls=0&rel=0&modestbranding=1&cc_load_policy=0&iv_load_policy=3&fs=0&disablekb=1&start=${whole(startSec)}${autoplay ? '&autoplay=1' : ''}`;
  return `https://www.youtube.com/embed/${assertId(id)}?${params}`;
}

/** `embed-top`'s page with the app's origin; the app sends `APP_REFERER` as the Referer of this first request. */
export function appRefererUrl(id: string, startSec = 0, autoplay = false): string {
  return `${embedTopUrl(id, startSec, autoplay)}&origin=${APP_ORIGIN}`;
}

export function watchMobileUrl(id: string, startSec = 0): string {
  return `https://m.youtube.com/watch?v=${assertId(id)}&t=${whole(startSec)}s`;
}

export function hostedPlayerUrl(base: string, id: string, startSec = 0, volume = 20): string {
  const vol = Math.max(0, Math.min(100, Math.round(Number.isFinite(volume) ? volume : 0)));
  return `${base}${base.includes('?') ? '&' : '?'}v=${assertId(id)}&start=${whole(startSec)}&vol=${vol}`;
}

// ---- navigation ------------------------------------------------------------

const ALLOWED_HOSTS = [
  'com.personal.kanjiapp',
  'localhost',
  'youtube.com',
  'youtube-nocookie.com',
  'googlevideo.com',
  'google.com',
  'ytimg.com',
  'gstatic.com',
];

function hostOf(url: string): string | null {
  const match = /^https?:\/\/([^/?#:]+)/i.exec(url);
  return match ? match[1].toLowerCase() : null;
}

function hostIn(host: string, list: readonly string[]): boolean {
  return list.some((h) => host === h || host.endsWith(`.${h}`));
}

export interface LoadRequest {
  url: string;
  /** iOS: 'click', 'formsubmit', 'other' … */
  navigationType?: string;
  isTopFrame?: boolean;
}

/**
 * Whether the web view may load this request: http(s) pages of YouTube, Google (consent, sign-in) and the video hosts
 * stay inside the frame; other schemes (app links, mailto), other sites and any tap on a link (the YouTube logo,
 * "Watch on YouTube") are refused. Our own navigations (`kp.cue`, redirects) are not taps. `hostedHost` is the host of
 * `HOSTED_PLAYER_URL`.
 */
export function allowNavigation(request: LoadRequest, hostedHost: string | null = hostOf(HOSTED_PLAYER_URL)): boolean {
  const { url } = request;
  if (url === 'about:blank' || url === 'about:srcdoc') return true;
  const host = hostOf(url);
  if (!host) return false;
  if (request.navigationType === 'click') return false;
  if (hostedHost && host === hostedHost) return true;
  if (/^http:/i.test(url)) return false;
  return hostIn(host, ALLOWED_HOSTS);
}

// ---- the injected `kp` -----------------------------------------------------

export type TopStrategy = 'embed-top' | 'app-referer' | 'watch-mobile';

/** Hides YouTube's own overlays and makes the video fill the page. */
export const EMBED_TOP_CSS = [
  'html,body{margin:0!important;padding:0!important;background:#000!important;overflow:hidden!important}',
  '.ytp-chrome-top,.ytp-pause-overlay,.ytp-watermark,.ytp-gradient-top,.ytp-gradient-bottom,.ytp-chrome-bottom,.ytp-large-play-button,.ytp-title,.ytp-show-cards-title,.ytp-ce-element,.ytp-endscreen-content,.ytp-youtube-button,.ytp-spinner{display:none!important}',
  '.html5-video-player,.html5-video-container{width:100%!important;height:100%!important}',
  'video{width:100%!important;height:100%!important;left:0!important;top:0!important}',
].join('\n');

/** The phone watch page cut down to the player. The rest is hidden by walking up from the player (script below). */
export const WATCH_MOBILE_CSS = [
  'html,body{margin:0!important;padding:0!important;background:#000!important;overflow:hidden!important}',
  'ytm-mobile-topbar-renderer,ytm-header-bar,ytm-pivot-bar-renderer,ytm-mealbar-promo-renderer,ytm-app-promo-banner-renderer,ytm-promoted-sparkles-web-renderer,ytm-comments-entry-point-header-renderer,ytm-companion-slot,.mobile-topbar-header,.ytp-chrome-top,.ytp-pause-overlay,.ytp-watermark,.ytp-gradient-top,.ytp-gradient-bottom,.ytp-chrome-bottom,.ytp-large-play-button,.ytp-paid-content-overlay,.ytp-ce-element,.ytp-endscreen-content,.ytp-spinner{display:none!important}',
  '#player-container-id,#player-container,#player,.html5-video-player{position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;max-height:none!important;margin:0!important;padding:0!important;z-index:2147483646!important;background:#000!important}',
  '.html5-video-container{width:100%!important;height:100%!important}',
  'video{width:100%!important;height:100%!important;left:0!important;top:0!important}',
].join('\n');

function jsString(value: string): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export interface TopScriptOptions {
  kind: TopStrategy;
  /** Volume (0-100) set once the video is there; null leaves it alone. */
  startVolume: number | null;
}

/**
 * The script injected into the top-level YouTube page (before content loads and again after; it installs once). It
 * defines `window.kp` over the page's `<video>` and posts `ready`, `duration`, `time` (every 250 ms while playing),
 * `state` and `error` (the video's own error, or the text YouTube shows in place of the player) through
 * `ReactNativeWebView`. `cue` / `load` navigate to the other video; the script runs again on that page. For
 * `app-referer` the component changes the web view's source instead (a Referer header only goes with the first request).
 */
export function buildTopPageScript({ kind, startVolume }: TopScriptOptions): string {
  const watch = kind === 'watch-mobile';
  const css = watch ? WATCH_MOBILE_CSS : EMBED_TOP_CSS;
  const vol = startVolume == null ? 'null' : String(Math.max(0, Math.min(100, Math.round(startVolume))));
  // The URL templates are written by the builders above so the page and the app agree.
  const embedTpl = embedTopUrl('AAAAAAAAAAA', 0).replace('AAAAAAAAAAA', '%ID%').replace('start=0', 'start=%S%');
  const watchTpl = watchMobileUrl('AAAAAAAAAAA', 0).replace('AAAAAAAAAAA', '%ID%').replace('t=0s', 't=%S%s');
  return `(function () {
  if (window.__kpInstalled) return;
  window.__kpInstalled = true;
  var KIND = ${jsString(watch ? 'watch-mobile' : 'embed-top')}, CSS = ${jsString(css)}, START_VOLUME = ${vol};
  var video = null, ready = false, queue = [], lastDuration = -1, timer = null, lastErrorText = '', attachedAt = 0;
  function post(o) { try { window.ReactNativeWebView.postMessage(JSON.stringify(o)); } catch (e) {} }
  function postError(code, text) {
    text = String(text || '').replace(/\\s+/g, ' ').slice(0, 200);
    var key = code + ':' + text;
    if (key === lastErrorText) return;
    lastErrorText = key;
    post({ t: 'error', code: code, text: text });
  }
  function addCss() {
    try {
      var st = document.createElement('style');
      st.textContent = CSS;
      (document.head || document.documentElement).appendChild(st);
    } catch (e) {}
  }
  function url(id, s, play) {
    var u = ${jsString(watch ? watchTpl : embedTpl)}.replace('%ID%', id).replace('%S%', String(Math.max(0, Math.floor(s) || 0)));
    return (KIND === 'embed-top' && play) ? u + '&autoplay=1' : u;
  }
  function go(id, s, play) {
    if (!/^[A-Za-z0-9_-]{11}$/.test(String(id))) return;
    try { if (play) sessionStorage.setItem('kpPlay', '1'); else sessionStorage.removeItem('kpPlay'); } catch (e) {}
    location.href = url(id, s, play);
  }
  function now() { return video && isFinite(video.currentTime) ? video.currentTime : 0; }
  function postTime() { post({ t: 'time', ms: Math.round(now() * 1000) }); }
  function postDuration() {
    var d = video ? video.duration : 0;
    if (isFinite(d) && d > 0 && d !== lastDuration) { lastDuration = d; post({ t: 'duration', sec: d }); }
  }
  function startPolling() { if (!timer) timer = setInterval(postTime, ${TOP_POLL_MS}); }
  function stopPolling() { if (timer) { clearInterval(timer); timer = null; } }
  function run(fn) { if (ready) { try { fn(); } catch (e) {} } else queue.push(fn); }
  function markReady() {
    if (ready || !video) return;
    ready = true;
    if (START_VOLUME !== null) { try { video.volume = START_VOLUME / 100; } catch (e) {} }
    post({ t: 'ready' });
    postDuration();
    post({ t: 'state', s: video.paused ? 5 : 1 });
    try { if (sessionStorage.getItem('kpPlay') === '1') { sessionStorage.removeItem('kpPlay'); video.play(); } } catch (e) {}
    while (queue.length) { try { queue.shift()(); } catch (e) {} }
  }
  function state(s) { post({ t: 'state', s: s }); postDuration(); }
  function attach(v) {
    if (video === v) return;
    video = v;
    attachedAt = Date.now();
    try { v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); } catch (e) {}
    v.addEventListener('loadedmetadata', function () { markReady(); postDuration(); });
    v.addEventListener('durationchange', postDuration);
    v.addEventListener('playing', function () { state(1); postTime(); startPolling(); });
    v.addEventListener('pause', function () { if (!v.ended) { state(2); stopPolling(); postTime(); } });
    v.addEventListener('ended', function () { state(0); stopPolling(); postTime(); });
    v.addEventListener('waiting', function () { state(3); });
    v.addEventListener('seeked', postTime);
    v.addEventListener('error', function () {
      var e = v.error;
      postError(e && e.code ? e.code : -1, 'video: ' + (e && e.message ? e.message : 'error'));
    });
    if (v.readyState >= 1) markReady();
  }
  window.kp = {
    cue: function (id, s) { go(id, s, false); },
    load: function (id, s) { go(id, s, true); },
    seek: function (s) { run(function () { video.currentTime = s; postTime(); }); },
    play: function () { run(function () { var p = video.play(); if (p && p.catch) p.catch(function (e) { postError(-1, 'play: ' + (e && e.message)); }); }); },
    pause: function () { run(function () { video.pause(); }); },
    mute: function () { run(function () { video.muted = true; }); },
    unmute: function () { run(function () { video.muted = false; }); },
    setVolume: function (n) { run(function () { video.volume = Math.max(0, Math.min(1, n / 100)); }); },
    volume: function (n) { window.kp.setVolume(n); }
  };
  // Watch page: hide everything outside the player by walking up from it, so no layout of YouTube's has to be known.
  function isolate() {
    if (KIND !== 'watch-mobile' || !video || !document.body) return;
    var node = video.closest ? (video.closest('.html5-video-player') || video) : video;
    while (node && node !== document.body && node.parentElement) {
      var kids = node.parentElement.children;
      for (var i = 0; i < kids.length; i++) {
        var el = kids[i];
        if (el !== node && !/^(STYLE|SCRIPT|LINK)$/.test(el.tagName)) el.style.setProperty('display', 'none', 'important');
      }
      node = node.parentElement;
    }
  }
  // YouTube's message in place of the player, and consent pages: reported as an error text, never clicked.
  var ERROR_SELECTORS = ['.ytp-error-content-wrap-reason', '.ytp-error', 'ytm-player-error-message-renderer', '.player-error-message', 'yt-player-error-message-renderer'];
  var ERROR_WORDS = /video unavailable|not available|configuration error|sign in to confirm|playback on other websites|an error occurred|unavailable|private video|age-restricted/i;
  var CONSENT_WORDS = /before you continue|consent|cookies and data|accept all|reject all/i;
  function checkPageText() {
    if (ready) return;
    var i, el, text;
    if (/(^|\\.)consent\\.(youtube|google)\\.com$/.test(location.hostname)) {
      postError(-1, 'consent page: ' + ((document.body && document.body.innerText) || location.href));
      return;
    }
    for (i = 0; i < ERROR_SELECTORS.length; i++) {
      el = document.querySelector(ERROR_SELECTORS[i]);
      text = el && (el.innerText || el.textContent);
      if (text && text.replace(/\\s+/g, '')) { postError(-1, text); return; }
    }
    text = (document.body && document.body.innerText) || '';
    if (CONSENT_WORDS.test(text.slice(0, 600)) && !document.querySelector('video')) { postError(-1, 'consent? ' + text); return; }
    if (!document.querySelector('video') && ERROR_WORDS.test(text)) postError(-1, text);
  }
  function scan() {
    var v = document.querySelector('video');
    if (v) attach(v);
    isolate();
    checkPageText();
    if (video && !ready && Date.now() - attachedAt > 2000) markReady(); // some embeds load the media only on play
  }
  addCss();
  var scanTimer = null;
  function schedule() { if (!scanTimer) scanTimer = setTimeout(function () { scanTimer = null; scan(); }, 100); }
  try { new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true }); } catch (e) {}
  var polls = 0;
  var poll = setInterval(function () {
    scan();
    if (++polls > 40) clearInterval(poll);
  }, 500);
  scan();
})();
true;`;
}
