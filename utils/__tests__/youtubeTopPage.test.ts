import { TIME_POLL_MS } from '../youtubeBridge';
import {
  allowNavigation,
  appRefererUrl,
  APP_REFERER,
  buildTopPageScript,
  embedTopUrl,
  EMBED_TOP_CSS,
  HOSTED_PLAYER_URL,
  hostedPlayerUrl,
  TOP_POLL_MS,
  watchMobileUrl,
  WATCH_MOBILE_CSS,
} from '../youtubeTopPage';

const ID = 'dQw4w9WgXcQ';

describe('the page addresses', () => {
  it('embed-top is the embed page with the player parameters and the start', () => {
    expect(embedTopUrl(ID, 30.9)).toBe(
      `https://www.youtube.com/embed/${ID}?playsinline=1&enablejsapi=1&controls=0&rel=0&modestbranding=1&cc_load_policy=0&iv_load_policy=3&fs=0&disablekb=1&start=30`,
    );
    expect(embedTopUrl(ID, 0, true)).toContain('&autoplay=1');
    expect(embedTopUrl(ID, -4)).toContain('start=0');
  });

  it('app-referer adds the app origin', () => {
    expect(appRefererUrl(ID, 8)).toBe(`${embedTopUrl(ID, 8)}&origin=https://com.personal.kanjiapp`);
    expect(APP_REFERER).toBe('https://com.personal.kanjiapp/');
  });

  it('watch-mobile is the phone watch page at a second', () => {
    expect(watchMobileUrl(ID, 12)).toBe(`https://m.youtube.com/watch?v=${ID}&t=12s`);
  });

  it('hosted carries the id, start and volume, and clamps', () => {
    expect(hostedPlayerUrl('https://x.invalid/player/', ID, 5, 30)).toBe(`https://x.invalid/player/?v=${ID}&start=5&vol=30`);
    expect(hostedPlayerUrl('https://x.invalid/p?a=1', ID, 0, 500)).toBe(`https://x.invalid/p?a=1&v=${ID}&start=0&vol=100`);
    expect(HOSTED_PLAYER_URL).toBe('');
  });

  it('refuse a bad id', () => {
    expect(() => embedTopUrl('x"y')).toThrow();
    expect(() => watchMobileUrl('short')).toThrow();
    expect(() => hostedPlayerUrl('https://x.invalid/', 'no')).toThrow();
  });
});

describe('allowNavigation', () => {
  const ok = (url: string, navigationType = 'other') => allowNavigation({ url, navigationType }, null);

  it('keeps YouTube, Google consent and the video hosts inside the frame', () => {
    expect(ok(embedTopUrl(ID))).toBe(true);
    expect(ok(watchMobileUrl(ID))).toBe(true);
    expect(ok('https://m.youtube.com/watch?v=x')).toBe(true);
    expect(ok('https://www.youtube-nocookie.com/embed/x')).toBe(true);
    expect(ok('https://rr3---sn-x.googlevideo.com/videoplayback')).toBe(true);
    expect(ok('https://accounts.google.com/ServiceLogin')).toBe(true);
    expect(ok('https://consent.youtube.com/m?continue=x')).toBe(true);
    expect(ok('https://com.personal.kanjiapp/')).toBe(true);
    expect(ok('about:blank')).toBe(true);
  });

  it('refuses other schemes, other sites and plain http', () => {
    expect(ok('youtube://watch?v=x')).toBe(false);
    expect(ok('vnd.youtube://x')).toBe(false);
    expect(ok('mailto:a@b.c')).toBe(false);
    expect(ok('https://example.com/')).toBe(false);
    expect(ok('https://notyoutube.com/')).toBe(false);
    expect(ok('https://youtube.com.evil.example/')).toBe(false);
    expect(ok('http://www.youtube.com/watch?v=x')).toBe(false);
    expect(ok('javascript:alert(1)')).toBe(false);
  });

  it('refuses a tap on a link even to YouTube (the logo), but not our own navigation or a form', () => {
    expect(ok('https://www.youtube.com/watch?v=x', 'click')).toBe(false);
    expect(ok('https://www.youtube.com/', 'click')).toBe(false);
    expect(ok('https://consent.youtube.com/save', 'formsubmit')).toBe(true);
  });

  it('allows the hosted page once it has an address', () => {
    expect(allowNavigation({ url: 'https://player.example.invalid/?v=x' }, 'player.example.invalid')).toBe(true);
    expect(allowNavigation({ url: 'https://player.example.invalid/?v=x' }, null)).toBe(false);
  });
});

describe('the injected script', () => {
  it('keeps the same time poll as the IFrame page, and the page CSS hides the overlays', () => {
    expect(TOP_POLL_MS).toBe(TIME_POLL_MS);
    for (const part of ['.ytp-chrome-top', '.ytp-pause-overlay', '.ytp-watermark', '.ytp-gradient-top', '.ytp-chrome-bottom']) {
      expect(EMBED_TOP_CSS).toContain(part);
    }
    expect(WATCH_MOBILE_CSS).toContain('#player-container-id');
    expect(WATCH_MOBILE_CSS).toContain('ytm-mobile-topbar-renderer');
  });

  it('defines the bridge over the video element and posts the five messages', () => {
    const script = buildTopPageScript({ kind: 'embed-top', startVolume: 20 });
    for (const call of ['window.kp', 'video.currentTime', 'video.play()', 'video.pause()', 'video.muted', 'ReactNativeWebView.postMessage']) {
      expect(script).toContain(call);
    }
    for (const t of ["t: 'ready'", "t: 'time'", "t: 'state'", "t: 'error'", "t: 'duration'"]) expect(script).toContain(t);
  });

  it('walks up from the player on the watch page only', () => {
    expect(buildTopPageScript({ kind: 'watch-mobile', startVolume: null })).toContain('"watch-mobile"');
    expect(buildTopPageScript({ kind: 'embed-top', startVolume: null })).toContain('"embed-top"');
    expect(buildTopPageScript({ kind: 'app-referer', startVolume: null })).toContain('"embed-top"');
  });
});

type Listener = () => void;

/** Runs the real script against a fake page: a `<video>` that can be driven, a location and the post box. */
function runTop(kind: 'embed-top' | 'watch-mobile', opts: { video?: boolean; readyState?: number; errorText?: string; hostname?: string; kpPlay?: boolean } = {}) {
  const posted: Record<string, any>[] = [];
  const listeners: Record<string, Listener[]> = {};
  const fire = (name: string) => (listeners[name] ?? []).forEach((fn) => fn());
  const video: Record<string, any> = {
    readyState: opts.readyState ?? 0,
    currentTime: 0,
    duration: NaN,
    paused: true,
    ended: false,
    muted: false,
    volume: 1,
    error: null,
    setAttribute: () => undefined,
    addEventListener: (name: string, fn: Listener) => (listeners[name] ??= []).push(fn),
    play: jest.fn(() => {
      video.paused = false;
      fire('playing');
      return Promise.resolve();
    }),
    pause: jest.fn(() => {
      video.paused = true;
      fire('pause');
    }),
  };
  const store = new Map<string, string>(opts.kpPlay ? [['kpPlay', '1']] : []);
  const styles: string[] = [];
  const location: Record<string, any> = { hostname: opts.hostname ?? 'www.youtube.com', href: 'https://www.youtube.com/embed/x' };
  const doc: Record<string, any> = {
    createElement: () => ({}),
    documentElement: { appendChild: (el: { textContent: string }) => styles.push(el.textContent) },
    head: null,
    body: { innerText: '' },
    querySelector: (sel: string) => {
      if (sel === 'video') return opts.video === false ? null : video;
      if (opts.errorText && sel === '.ytp-error-content-wrap-reason') return { innerText: opts.errorText };
      return null;
    },
  };
  const win: Record<string, any> = { ReactNativeWebView: { postMessage: (s: string) => posted.push(JSON.parse(s)) } };
  class FakeObserver {
    observe() {}
  }
  new Function(
    'window',
    'document',
    'location',
    'sessionStorage',
    'MutationObserver',
    buildTopPageScript({ kind, startVolume: 20 }),
  )(win, doc, location, { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) }, FakeObserver);
  return { win, video, posted, fire, location, store, styles, doc };
}

describe('the injected script on a fake page', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('injects the CSS and posts ready, the duration and a cued state once the video has its metadata', () => {
    const page = runTop('embed-top', { readyState: 1 });
    expect(page.styles[0]).toContain('.ytp-chrome-top');
    expect(page.video.volume).toBe(0.2);
    expect(page.posted.filter((m) => m.t === 'ready')).toHaveLength(1);
    page.video.duration = 212;
    page.fire('durationchange');
    expect(page.posted).toContainEqual({ t: 'duration', sec: 212 });
    expect(page.posted).toContainEqual({ t: 'state', s: 5 });
  });

  it('waits for the video element, then for its metadata (or two seconds)', () => {
    const page = runTop('embed-top', { video: false });
    expect(page.posted.some((m) => m.t === 'ready')).toBe(false);
    // the video appears
    page.doc.querySelector = () => page.video;
    jest.advanceTimersByTime(500);
    expect(page.posted.some((m) => m.t === 'ready')).toBe(false);
    page.video.readyState = 1;
    page.fire('loadedmetadata');
    expect(page.posted.filter((m) => m.t === 'ready')).toHaveLength(1);

    const slow = runTop('embed-top');
    jest.advanceTimersByTime(2600);
    expect(slow.posted.filter((m) => m.t === 'ready')).toHaveLength(1);
  });

  it('drives the video element and posts time while it plays', () => {
    const page = runTop('embed-top', { readyState: 1 });
    page.posted.length = 0;
    page.win.kp.seek(30);
    expect(page.video.currentTime).toBe(30);
    expect(page.posted).toEqual([{ t: 'time', ms: 30000 }]);
    page.posted.length = 0;
    page.win.kp.play();
    expect(page.video.play).toHaveBeenCalled();
    expect(page.posted[0]).toEqual({ t: 'state', s: 1 });
    page.posted.length = 0;
    page.video.currentTime = 31;
    jest.advanceTimersByTime(TIME_POLL_MS * 2);
    expect(page.posted.filter((m) => m.t === 'time')).toEqual([
      { t: 'time', ms: 31000 },
      { t: 'time', ms: 31000 },
    ]);
    page.win.kp.pause();
    expect(page.video.pause).toHaveBeenCalled();
    page.posted.length = 0;
    jest.advanceTimersByTime(TIME_POLL_MS * 4);
    expect(page.posted).toEqual([]);
    page.win.kp.mute();
    expect(page.video.muted).toBe(true);
    page.win.kp.unmute();
    expect(page.video.muted).toBe(false);
    page.win.kp.setVolume(50);
    expect(page.video.volume).toBe(0.5);
    page.win.kp.volume(100);
    expect(page.video.volume).toBe(1);
  });

  it('holds commands sent before the video is ready', () => {
    const page = runTop('embed-top', { video: false });
    page.win.kp.seek(12);
    expect(page.video.currentTime).toBe(0);
    page.doc.querySelector = () => page.video;
    page.video.readyState = 1;
    jest.advanceTimersByTime(500);
    expect(page.video.currentTime).toBe(12);
  });

  it('posts the states of the video events', () => {
    const page = runTop('embed-top', { readyState: 1 });
    page.posted.length = 0;
    page.fire('waiting');
    page.video.ended = true;
    page.fire('ended');
    expect(page.posted.filter((m) => m.t === 'state').map((m) => m.s)).toEqual([3, 0]);
  });

  it('posts the video error and the error text YouTube shows in place of the player', () => {
    const page = runTop('embed-top', { readyState: 1 });
    page.video.error = { code: 4, message: 'not supported' };
    page.fire('error');
    expect(page.posted).toContainEqual({ t: 'error', code: 4, text: 'video: not supported' });

    const gone = runTop('embed-top', { video: false, errorText: 'Video unavailable. This video is not available' });
    jest.advanceTimersByTime(600);
    expect(gone.posted).toContainEqual({ t: 'error', code: -1, text: 'Video unavailable. This video is not available' });
    // said once
    jest.advanceTimersByTime(3000);
    expect(gone.posted.filter((m) => m.t === 'error')).toHaveLength(1);
  });

  it('reports a consent page as an error text, without clicking anything', () => {
    const page = runTop('watch-mobile', { video: false, hostname: 'consent.youtube.com' });
    page.doc.body.innerText = 'Before you continue to YouTube';
    jest.advanceTimersByTime(600);
    const error = page.posted.find((m) => m.t === 'error');
    expect(error?.code).toBe(-1);
    expect(error?.text).toContain('consent page');
  });

  it('cue and load navigate to the other video; load plays it on arrival', () => {
    const page = runTop('embed-top', { readyState: 1 });
    page.win.kp.cue('abcdefghijk', 41.7);
    expect(page.location.href).toBe(embedTopUrl('abcdefghijk', 41));
    expect(page.store.has('kpPlay')).toBe(false);
    page.win.kp.load('abcdefghijk', 3);
    expect(page.location.href).toBe(`${embedTopUrl('abcdefghijk', 3)}&autoplay=1`);
    expect(page.store.get('kpPlay')).toBe('1');
    page.location.href = 'unchanged';
    page.win.kp.cue('bad id', 1);
    expect(page.location.href).toBe('unchanged');

    const watch = runTop('watch-mobile', { readyState: 1 });
    watch.win.kp.cue('abcdefghijk', 9);
    expect(watch.location.href).toBe(watchMobileUrl('abcdefghijk', 9));
  });

  it('plays on arrival after a load, once', () => {
    const page = runTop('embed-top', { readyState: 1, kpPlay: true });
    expect(page.video.play).toHaveBeenCalledTimes(1);
    expect(page.store.has('kpPlay')).toBe(false);
  });
});
