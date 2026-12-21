import {
  availableStrategies,
  buildPlayerHtml,
  buildPlayerLoad,
  parseEmbedStrategy,
  READY_TIMEOUT_MS,
  DEFAULT_EMBED_STRATEGY,
  embedConfig,
  EMBED_STRATEGIES,
  parseBridgeMessage,
  playerStateName,
  TIME_POLL_MS,
  youtubeCommands,
  type HtmlEmbedStrategy,
} from '../youtubeBridge';

const ID = 'dQw4w9WgXcQ';

describe('embedConfig', () => {
  it('gives each strategy its own base url and origin', () => {
    expect(embedConfig('html-youtube')).toMatchObject({ baseUrl: 'https://www.youtube.com', origin: 'https://www.youtube.com' });
    expect(embedConfig('html-local')).toMatchObject({ baseUrl: 'https://localhost', origin: 'https://localhost' });
    expect(embedConfig('nocookie')).toMatchObject({
      baseUrl: 'https://www.youtube-nocookie.com',
      apiHost: 'https://www.youtube-nocookie.com',
    });
    expect(embedConfig('html-app')).toMatchObject({
      baseUrl: 'https://com.personal.kanjiapp/',
      origin: 'https://com.personal.kanjiapp',
      apiHost: 'https://www.youtube.com',
    });
    expect(EMBED_STRATEGIES).toContain(DEFAULT_EMBED_STRATEGY);
    // the one that played on the learner's phone
    expect(DEFAULT_EMBED_STRATEGY).toBe('html-local');
  });

  it('lists html-local first, the new ones after it, and hides hosted until it has an address', () => {
    expect(EMBED_STRATEGIES[0]).toBe('html-local');
    expect(EMBED_STRATEGIES).toEqual(
      expect.arrayContaining(['app-referer', 'html-app', 'html-youtube', 'nocookie', 'embed-top', 'watch-mobile', 'hosted']),
    );
    expect(availableStrategies('')).not.toContain('hosted');
    expect(availableStrategies('https://example.invalid/player/')).toContain('hosted');
    expect(parseEmbedStrategy('embed-top', '')).toBe('embed-top');
    expect(parseEmbedStrategy('hosted', '')).toBeNull();
    expect(parseEmbedStrategy('nonsense', '')).toBeNull();
    expect(parseEmbedStrategy(undefined, '')).toBeNull();
  });
});

describe('buildPlayerLoad', () => {
  it('gives the html strategies a page and a base url', () => {
    const load = buildPlayerLoad({ videoId: ID, strategy: 'html-local' });
    expect(load.source).toMatchObject({ baseUrl: 'https://localhost' });
    expect(load.script).toBeUndefined();
  });

  it('gives embed-top and watch-mobile an address and the injected bridge', () => {
    const top = buildPlayerLoad({ videoId: ID, strategy: 'embed-top', startSec: 12 });
    expect(top.source).toEqual({ uri: expect.stringContaining(`https://www.youtube.com/embed/${ID}?`) });
    expect((top.source as { uri: string }).uri).toContain('start=12');
    expect(top.script).toContain('window.kp');
    expect(top.userAgent).toContain('Safari');
    const watch = buildPlayerLoad({ videoId: ID, strategy: 'watch-mobile', startSec: 30 });
    expect(watch.source).toEqual({ uri: `https://m.youtube.com/watch?v=${ID}&t=30s` });
    expect(watch.script).toContain('window.kp');
  });

  it('sends the app id as the Referer for app-referer', () => {
    const load = buildPlayerLoad({ videoId: ID, strategy: 'app-referer', startSec: 5 });
    const uri = (load.source as { uri: string }).uri;
    expect(uri).toContain(`https://www.youtube.com/embed/${ID}?`);
    expect(uri).toContain('start=5');
    expect(uri).toContain('origin=https://com.personal.kanjiapp');
    expect((load.source as { headers?: unknown }).headers).toEqual({ Referer: 'https://com.personal.kanjiapp/' });
    expect((buildPlayerLoad({ videoId: ID, strategy: 'app-referer', autoplay: true }).source as { uri: string }).uri).toContain('autoplay=1');
  });

  it('points hosted at the page with the id, start and volume', () => {
    const load = buildPlayerLoad({ videoId: ID, strategy: 'hosted', startSec: 7, startVolume: 40, hostedUrl: 'https://example.invalid/p/' });
    expect(load.source).toEqual({ uri: `https://example.invalid/p/?v=${ID}&start=7&vol=40` });
  });
});

describe('parseBridgeMessage', () => {
  it('reads the five messages the page posts', () => {
    expect(parseBridgeMessage('{"t":"ready"}')).toEqual({ type: 'ready' });
    expect(parseBridgeMessage('{"t":"time","ms":1234.6}')).toEqual({ type: 'time', ms: 1235 });
    expect(parseBridgeMessage('{"t":"state","s":1}')).toEqual({ type: 'state', state: 'playing', code: 1 });
    expect(parseBridgeMessage('{"t":"state","s":-1}')).toEqual({ type: 'state', state: 'unstarted', code: -1 });
    expect(parseBridgeMessage('{"t":"error","code":153}')).toEqual({ type: 'error', code: 153 });
    expect(parseBridgeMessage('{"t":"error","code":-1,"text":"Video unavailable"}')).toEqual({
      type: 'error',
      code: -1,
      text: 'Video unavailable',
    });
    expect(parseBridgeMessage('{"t":"duration","sec":212.5}')).toEqual({ type: 'duration', sec: 212.5 });
  });

  it('is null for anything else', () => {
    expect(parseBridgeMessage('not json')).toBeNull();
    expect(parseBridgeMessage('null')).toBeNull();
    expect(parseBridgeMessage('[]')).toBeNull();
    expect(parseBridgeMessage('{"t":"other"}')).toBeNull();
    expect(parseBridgeMessage('{"t":"time","ms":"1"}')).toBeNull();
    expect(parseBridgeMessage('{"t":"time"}')).toBeNull();
    expect(parseBridgeMessage('{"t":"state","s":99}')).toBeNull();
    expect(parseBridgeMessage('{"t":"duration","sec":-3}')).toBeNull();
    expect(parseBridgeMessage(undefined)).toBeNull();
    expect(parseBridgeMessage(5)).toBeNull();
  });

  it('names the states', () => {
    expect(playerStateName(2)).toBe('paused');
    expect(playerStateName(3)).toBe('buffering');
    expect(playerStateName(5)).toBe('cued');
    expect(playerStateName(4)).toBeNull();
  });
});

describe('youtubeCommands', () => {
  it('builds the JS strings', () => {
    expect(youtubeCommands.cue(ID, 12.5)).toBe(`window.kp&&window.kp.cue("${ID}",12.5);true;`);
    expect(youtubeCommands.load(ID)).toBe(`window.kp&&window.kp.load("${ID}",0);true;`);
    expect(youtubeCommands.seek(30)).toBe('window.kp&&window.kp.seek(30);true;');
    expect(youtubeCommands.play()).toBe('window.kp&&window.kp.play();true;');
    expect(youtubeCommands.pause()).toBe('window.kp&&window.kp.pause();true;');
    expect(youtubeCommands.mute()).toBe('window.kp&&window.kp.mute();true;');
    expect(youtubeCommands.unmute()).toBe('window.kp&&window.kp.unmute();true;');
    expect(youtubeCommands.setVolume(20)).toBe('window.kp&&window.kp.setVolume(20);true;');
  });

  it('clamps numbers and refuses a bad id', () => {
    expect(youtubeCommands.seek(-4)).toBe('window.kp&&window.kp.seek(0);true;');
    expect(youtubeCommands.seek(NaN)).toBe('window.kp&&window.kp.seek(0);true;');
    expect(youtubeCommands.setVolume(250)).toBe('window.kp&&window.kp.setVolume(100);true;');
    expect(youtubeCommands.setVolume(-1)).toBe('window.kp&&window.kp.setVolume(0);true;');
    expect(() => youtubeCommands.cue('x");alert(1);//', 0)).toThrow();
    expect(() => youtubeCommands.load('short', 0)).toThrow();
  });
});

describe('buildPlayerHtml', () => {
  it('puts the player variables, the origin and the id in the page', () => {
    const html = buildPlayerHtml({ videoId: ID, strategy: 'html-youtube' });
    expect(html).toContain(`videoId: "${ID}"`);
    expect(html).toContain('controls: 0, playsinline: 1, rel: 0, modestbranding: 1, cc_load_policy: 0, iv_load_policy: 3, fs: 0, disablekb: 1, enablejsapi: 1');
    expect(html).toContain('origin: "https://www.youtube.com"');
    expect(html).toContain('src = "https://www.youtube.com/iframe_api"');
    expect(html).toContain('startVolume = 20');
    expect(html).toContain(`setInterval(postTime, ${TIME_POLL_MS})`);
  });

  it('html-app makes its own iframe with the app origin and the referrer policy, and attaches the player to it', () => {
    const html = buildPlayerHtml({ videoId: ID, strategy: 'html-app', startSec: 9 });
    expect(html).toContain('<meta name="referrer" content="strict-origin-when-cross-origin">');
    expect(html).toContain(`<iframe id="yt" src="https://www.youtube.com/embed/${ID}?enablejsapi=1&playsinline=1&controls=0&rel=0&modestbranding=1&cc_load_policy=0&iv_load_policy=3&fs=0&disablekb=1&origin=https%3A%2F%2Fcom.personal.kanjiapp&start=9"`);
    expect(html).toContain('referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media"');
    expect(html).toContain("new YT.Player('yt', {");
    expect(buildPlayerHtml({ videoId: ID, strategy: 'html-local' })).not.toContain('<iframe');
  });

  it('uses the nocookie host for that strategy and the local origin for the other', () => {
    const nc = buildPlayerHtml({ videoId: ID, strategy: 'nocookie' });
    expect(nc).toContain('src = "https://www.youtube-nocookie.com/iframe_api"');
    expect(nc).toContain('host: "https://www.youtube-nocookie.com"');
    const local = buildPlayerHtml({ videoId: ID, strategy: 'html-local' });
    expect(local).toContain('origin: "https://localhost"');
  });

  it('can leave the volume alone, and refuses a bad id', () => {
    expect(buildPlayerHtml({ videoId: ID, strategy: 'nocookie', startVolume: null })).toContain('startVolume = null');
    expect(() => buildPlayerHtml({ videoId: '"></script><script>', strategy: 'nocookie' })).toThrow();
  });
});

/** Runs the real page script against a fake window and a fake YT player. */
function runPage(strategy: HtmlEmbedStrategy) {
  const html = buildPlayerHtml({ videoId: ID, strategy });
  const script = /<script>([\s\S]*)<\/script>/.exec(html)![1];
  const posted: Record<string, unknown>[] = [];
  const calls: string[] = [];
  let events: Record<string, (e?: { data: number }) => void> = {};
  let playerOpts: Record<string, any> = {};
  let time = 0;
  let duration = 0;
  const win: Record<string, any> = { ReactNativeWebView: { postMessage: (s: string) => posted.push(JSON.parse(s)) } };
  const doc = {
    createElement: () => ({}) as Record<string, unknown>,
    head: { appendChild: () => win.onYouTubeIframeAPIReady() },
  };
  class FakePlayer {
    constructor(_el: string, opts: Record<string, any>) {
      playerOpts = opts;
      events = opts.events;
    }
    getCurrentTime = () => time;
    getDuration = () => duration;
    setVolume = (n: number) => calls.push(`volume ${n}`);
    seekTo = (s: number) => {
      calls.push(`seek ${s}`);
      time = s;
    };
    playVideo = () => calls.push('play');
    pauseVideo = () => calls.push('pause');
    mute = () => calls.push('mute');
    unMute = () => calls.push('unmute');
    cueVideoById = (o: { videoId: string; startSeconds: number }) => calls.push(`cue ${o.videoId} ${o.startSeconds}`);
    loadVideoById = (o: { videoId: string; startSeconds: number }) => calls.push(`load ${o.videoId} ${o.startSeconds}`);
  }
  new Function('window', 'document', 'YT', 'setInterval', 'clearInterval', script)(
    win,
    doc,
    { Player: FakePlayer },
    setInterval,
    clearInterval,
  );
  return {
    win,
    posted,
    calls,
    playerOpts: () => playerOpts,
    events: () => events,
    setTime: (t: number) => (time = t),
    setDuration: (d: number) => (duration = d),
  };
}

describe('the page script', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('creates the player, sets the volume on ready, posts ready and the duration', () => {
    const page = runPage('html-youtube');
    expect(page.playerOpts().videoId).toBe(ID);
    expect(page.playerOpts().playerVars).toMatchObject({ controls: 0, playsinline: 1, enablejsapi: 1, origin: 'https://www.youtube.com' });
    page.setDuration(200);
    page.events().onReady();
    expect(page.calls).toContain('volume 20');
    expect(page.posted).toEqual([{ t: 'ready' }, { t: 'duration', sec: 200 }]);
  });

  it('holds commands sent before ready and runs them after', () => {
    const page = runPage('nocookie');
    page.win.kp.cue(ID, 5);
    page.win.kp.setVolume(40);
    expect(page.calls).toEqual([]);
    page.events().onReady();
    expect(page.calls).toEqual(['volume 20', `cue ${ID} 5`, 'volume 40']);
  });

  it('posts the time every poll while playing and stops when paused', () => {
    const page = runPage('html-local');
    page.events().onReady();
    page.posted.length = 0;
    page.setTime(1.5);
    page.events().onStateChange({ data: 1 });
    expect(page.posted).toEqual([{ t: 'state', s: 1 }, { t: 'time', ms: 1500 }]);
    page.posted.length = 0;
    page.setTime(1.75);
    jest.advanceTimersByTime(TIME_POLL_MS * 2);
    expect(page.posted).toEqual([
      { t: 'time', ms: 1750 },
      { t: 'time', ms: 1750 },
    ]);
    page.events().onStateChange({ data: 2 });
    page.posted.length = 0;
    jest.advanceTimersByTime(TIME_POLL_MS * 4);
    expect(page.posted).toEqual([]);
  });

  it('posts -2 "no ready" when the player is not ready in time, and nothing when it is', () => {
    const late = runPage('html-local');
    jest.advanceTimersByTime(READY_TIMEOUT_MS);
    expect(late.posted).toContainEqual({ t: 'error', code: -2, text: 'no ready' });
    const ok = runPage('html-local');
    ok.events().onReady();
    jest.advanceTimersByTime(READY_TIMEOUT_MS);
    expect(ok.posted.filter((m) => m.t === 'error')).toEqual([]);
  });

  it('runs injected commands and posts errors', () => {
    const page = runPage('html-youtube');
    page.events().onReady();
    new Function('window', youtubeCommands.seek(12.5))(page.win);
    new Function('window', youtubeCommands.load(ID, 3))(page.win);
    new Function('window', youtubeCommands.mute())(page.win);
    expect(page.calls).toEqual(expect.arrayContaining(['seek 12.5', `load ${ID} 3`, 'mute']));
    page.events().onError({ data: 153 });
    expect(page.posted).toContainEqual({ t: 'error', code: 153, text: 'player error' });
  });
});
