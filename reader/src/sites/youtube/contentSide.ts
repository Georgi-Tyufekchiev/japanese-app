import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import { setPlayer } from '../../overlay/player';
import { useOverlay } from '../../overlay/store';
import { loadEnabled } from '../../overlay/enabled';
import { loadEnglish } from '../../overlay/english';
import { startKeys } from '../../overlay/keys';
import { startWatchRecorder } from '../../overlay/watchRecorder';
import { loadPanel } from '../../overlay/panelState';
import { loadFurigana, readTrack } from '../../overlay/track';
import { cleanCues } from '../../subtitles/clean';
import { alignEnglish, cleanEnglish } from '../../subtitles/english';
import { parseJson3 } from '../../subtitles/json3';
import { cueIndexAt } from '../../subtitles/timing';
import { SubtitleError } from '../../subtitles/types';
import { BRIDGE, isEnglishCode, isJapaneseCode, pickEnglish, pickJapanese, readFromPage, videoIdOf, type ToPage } from './bridge';

/**
 * The YouTube adapter's content-script half (docs/pc-reader.md 6.6): follows the single-page navigation, asks the
 * page side for the Japanese track, parses what the player downloaded and follows the video's clock. Ads play in
 * the same <video>, so no line shows while one does.
 */
export function startYouTube(ctx: ContentScriptContext): void {
  let videoId: string | null = null;
  const log = (...args: unknown[]) => console.info('[Onigi Reader]', ...args);
  log('content script started');
  void loadFurigana();
  void loadPanel();
  void loadEnglish();
  startKeys(ctx);
  startWatchRecorder(ctx);
  const video = () => document.querySelector<HTMLVideoElement>('#movie_player video');
  // YouTube's <video> takes a new time directly (Netflix's won't: its adapter will seek through the player API).
  setPlayer({
    paused: () => video()?.paused ?? true,
    pause: () => video()?.pause(),
    play: () => void video()?.play(),
    time: () => (video()?.currentTime ?? 0) * 1000,
    seek: (ms) => {
      const v = video();
      if (v) v.currentTime = ms / 1000;
    },
    // The channel is the show: its name under the video (the owner row of the watch page).
    source: () => ({
      site: 'youtube',
      videoId: videoIdOf(location.href),
      title: (document.querySelector('ytd-watch-metadata h1')?.textContent ?? document.title.replace(/ - YouTube$/, '')).trim().slice(0, 200),
      show: document.querySelector('ytd-watch-metadata #owner ytd-channel-name a, #owner #channel-name a')?.textContent?.trim().slice(0, 60) || null,
    }),
  });
  const send = (kind: ToPage['kind']) =>
    videoId && window.postMessage({ bridge: BRIDGE, from: 'content', kind, videoId } satisfies ToPage, location.origin);

  const on = () => useOverlay.getState().enabled === true;
  const onNavigate = () => {
    const next = videoIdOf(location.href);
    if (next === videoId) return;
    videoId = next;
    hideNativeCaptions(false);
    const enabled = useOverlay.getState().enabled;
    // Until the setting is read, nothing shows (no "off" mark flashing by).
    const status = !next || enabled === null ? ({ kind: 'idle' } as const) : enabled ? ({ kind: 'waiting' } as const) : ({ kind: 'off' } as const);
    useOverlay.setState({ status, cues: [], lines: [], knowledge: {}, index: -1, popup: null, explained: null, ...NO_ENGLISH });
    // Off (or not read yet): nothing is turned on; YouTube stays as the learner left it.
    if (!next || !on()) return;
    log('video', next);
    send('hello');
    send('japanese');
  };

  // Turned off: the line goes and YouTube's captions are put back. Turned on: the current video starts again.
  const unsubscribe = useOverlay.subscribe((state, previous) => {
    if (state.enabled === previous.enabled) return;
    if (state.enabled === false) {
      send('restore');
      hideNativeCaptions(false);
      useOverlay.setState({ status: videoId ? { kind: 'off' } : { kind: 'idle' }, cues: [], lines: [], knowledge: {}, index: -1, popup: null, explained: null, ...NO_ENGLISH });
      log('turned off');
    } else if (state.enabled === true) {
      videoId = null;
      onNavigate();
    }
  });
  ctx.onInvalidated(unsubscribe);

  ctx.addEventListener(window, 'message', (event) => {
    if (event.source !== window) return;
    const message = readFromPage(event.data);
    if (!message || message.videoId !== videoId || !on()) return;
    if (message.kind === 'tracks') {
      log('tracks', message.tracks.map((t) => t.languageCode + (t.asr ? ' (auto)' : '')).join(', ') || 'none');
      useOverlay.setState({ englishTrack: pickEnglish(message.tracks) !== null });
      if (!pickJapanese(message.tracks)) useOverlay.setState({ status: { kind: 'no-japanese', tracks: message.tracks.length } });
      return;
    }
    if (isEnglishCode(message.languageCode) && !message.asr) {
      try {
        const englishCues = cleanEnglish(parseJson3(message.text));
        log(`English track: ${englishCues.length} lines`);
        useOverlay.setState((s) => ({ englishTrack: true, englishCues, english: alignEnglish(s.cues, englishCues) }));
      } catch {
        // No English line, the rest works.
      }
      return;
    }
    if (!isJapaneseCode(message.languageCode)) return;
    try {
      const cues = cleanCues(parseJson3(message.text));
      log(`Japanese track${message.asr ? ' (auto-generated)' : ''}: ${cues.length} lines`);
      useOverlay.setState((s) => ({ cues, index: -1, english: alignEnglish(cues, s.englishCues) }));
      hideNativeCaptions(cues.length > 0);
      follow();
      const forVideo = videoId;
      const started = performance.now();
      void readTrack(cues, message.asr, () => videoId === forVideo).then(() =>
        log(`words read in ${Math.round(performance.now() - started)} ms`),
      );
    } catch (e) {
      const text = e instanceof SubtitleError ? e.message : 'This track could not be read.';
      useOverlay.setState({ status: { kind: 'error', message: text } });
    }
  });

  // YouTube's own navigation event, plus the URL as a fallback if it is ever renamed.
  ctx.addEventListener(document, 'yt-navigate-finish' as keyof DocumentEventMap, onNavigate);
  ctx.setInterval(onNavigate, 1000);
  // The on / off setting first, so nothing is turned on when the learner has the overlay off; once read, the
  // subscription above starts the current video (or shows the off mark).
  void loadEnabled();

  const follow = () => {
    const { cues, index } = useOverlay.getState();
    if (!cues.length) return;
    const player = document.getElementById('movie_player');
    const video = player?.querySelector('video');
    const next = !video || player?.classList.contains('ad-showing') ? -1 : cueIndexAt(cues, video.currentTime * 1000);
    if (next !== index) useOverlay.setState({ index: next });
  };
  // Every frame while the tab is shown, for lines that change on time; the video's own events (which don't
  // bubble, hence capture) keep it right when frames are throttled, and after a seek or a pause.
  const frame = () => {
    if (!ctx.isValid) return;
    follow();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  for (const type of ['timeupdate', 'seeked', 'play', 'pause'] as const)
    ctx.addEventListener(document, type, follow, { capture: true });
  ctx.onInvalidated(() => {
    hideNativeCaptions(false);
    setPlayer(null);
  });
}

const HIDE_ID = 'onigi-reader-hide-captions';

/** Nothing English yet (a new video, or turned off). */
const NO_ENGLISH = { englishTrack: null, englishCues: [], english: [] };

/** YouTube's own captions stay on (the player needs them to load the track) but aren't drawn under ours. */
function hideNativeCaptions(hide: boolean): void {
  const existing = document.getElementById(HIDE_ID);
  if (!hide) return existing?.remove();
  if (existing) return;
  const style = document.createElement('style');
  style.id = HIDE_ID;
  style.textContent = '#movie_player .ytp-caption-window-container { visibility: hidden !important; }';
  document.head.append(style);
}
