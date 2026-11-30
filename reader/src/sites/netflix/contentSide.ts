import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import { setPlayer } from '../../overlay/player';
import { useOverlay } from '../../overlay/store';
import { loadEnabled } from '../../overlay/enabled';
import { loadEnglish } from '../../overlay/english';
import { startKeys } from '../../overlay/keys';
import { startWatchRecorder } from '../../overlay/watchRecorder';
import { loadPanel } from '../../overlay/panelState';
import { restoreRemembered, resetFile, siteTrackWanted, startSubtitleFiles } from '../../overlay/subtitleFile';
import { loadFurigana, readTrack } from '../../overlay/track';
import { cleanCues } from '../../subtitles/clean';
import { alignEnglish, cleanEnglish } from '../../subtitles/english';
import { parseImsc } from '../../subtitles/imsc';
import { cueIndexAt } from '../../subtitles/timing';
import { SubtitleError } from '../../subtitles/types';
import {
  BRIDGE,
  describeTitle,
  imageOnly,
  isEnglish,
  isJapanese,
  pickEnglish,
  pickJapanese,
  readFromPage,
  videoIdOf,
  type NetflixTitle,
  type ToPage,
} from './bridge';

type Body = ToPage extends infer M ? (M extends ToPage ? Omit<M, 'bridge' | 'from' | 'videoId'> : never) : never;

/** The message for a title whose Japanese subtitles are pictures (docs/pc-reader.md 6.6). */
export const IMAGE_TRACK_MESSAGE = "This title's Japanese subtitles are images; Onigi Reader can't read them.";

/**
 * The Netflix adapter's content-script half (docs/pc-reader.md 4.1.1): follows the single-page navigation, asks the
 * page side for the Japanese track, parses it and follows the video's clock. Seeking, playing and pausing go through
 * the page side, because Netflix's playback breaks when the video's time is written.
 */
export function startNetflix(ctx: ContentScriptContext): void {
  let videoId: string | null = null;
  let title: NetflixTitle | null = null;
  const log = (...args: unknown[]) => console.info('[Onigi Reader]', ...args);
  log('content script started');
  void loadFurigana();
  void loadPanel();
  void loadEnglish();
  startKeys(ctx);
  startWatchRecorder(ctx);

  const send = (message: Body) =>
    videoId && window.postMessage({ bridge: BRIDGE, from: 'content', videoId, ...message } satisfies ToPage, location.origin);
  const video = () => document.querySelector<HTMLVideoElement>('[data-uia="video-canvas"] video') ?? document.querySelector('video');
  setPlayer({
    paused: () => video()?.paused ?? true,
    pause: () => send({ kind: 'pause' }),
    play: () => send({ kind: 'play' }),
    time: () => (video()?.currentTime ?? 0) * 1000,
    seek: (ms) => send({ kind: 'seek', ms: Math.max(0, ms) }),
    source: () => {
      const named = title ? describeTitle(title) : null;
      return {
        site: 'netflix',
        kind: 'netflix',
        videoId: videoIdOf(location.href),
        title: named?.title ?? document.title.replace(/\s*\|\s*Netflix$/, '').trim().slice(0, 200),
        show: named?.show ?? null,
      };
    },
  });

  // A subtitle file the learner gives takes the place of the title's own track, e.g. when its subtitles are images.
  startSubtitleFiles(ctx, {
    video,
    hideNative: hideNativeCaptions,
    restore: () => {
      videoId = null;
      onNavigate();
    },
  });

  const on = () => useOverlay.getState().enabled === true;
  // Bumped when the overlay is switched off, so a read still going for the same video stops (and stays stopped if it is switched on again).
  let readEpoch = 0;
  const onNavigate = () => {
    const next = videoIdOf(location.href);
    if (next === videoId) return;
    videoId = next;
    title = null;
    hideNativeCaptions(false);
    resetFile();
    const enabled = useOverlay.getState().enabled;
    // Until the setting is read, nothing shows (no "off" mark flashing by).
    const status = !next || enabled === null ? ({ kind: 'idle' } as const) : enabled ? ({ kind: 'waiting' } as const) : ({ kind: 'off' } as const);
    useOverlay.setState({ status, cues: [], lines: [], knowledge: {}, index: -1, popup: null, explained: null, ...NO_ENGLISH });
    if (!next || !on()) return;
    log('video', next);
    send({ kind: 'japanese' });
    void restoreRemembered();
  };

  // Turned off: the line goes and Netflix's captions show again. Turned on: the current video starts again.
  const unsubscribe = useOverlay.subscribe((state, previous) => {
    if (state.enabled === previous.enabled) return;
    if (state.enabled === false) {
      readEpoch += 1;
      hideNativeCaptions(false);
      resetFile();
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
    if (message.kind === 'title') {
      const { title: name, episodeTitle, season, episode } = message;
      title = { title: name, episodeTitle, season, episode };
      return;
    }
    if (message.kind === 'tracks') {
      log('tracks', message.tracks.map((t) => t.language + (t.cc ? ' (CC)' : '') + (t.forced ? ' (forced)' : '') + (t.image ? ' (image)' : '')).join(', ') || 'none');
      useOverlay.setState({ englishTrack: pickEnglish(message.tracks) !== null });
      if (!siteTrackWanted()) return;
      if (imageOnly(message.tracks)) useOverlay.setState({ status: { kind: 'error', message: IMAGE_TRACK_MESSAGE } });
      else if (!pickJapanese(message.tracks)) useOverlay.setState({ status: { kind: 'no-japanese', tracks: message.tracks.length } });
      return;
    }
    if (isEnglish(message.track)) {
      try {
        const englishCues = cleanEnglish(parseImsc(message.text));
        log(`English track: ${englishCues.length} lines`);
        useOverlay.setState((s) => ({ englishTrack: true, englishCues, english: alignEnglish(s.cues, englishCues) }));
      } catch {
        // No English line, the rest works.
      }
      return;
    }
    if (!isJapanese(message.track) || !siteTrackWanted()) return;
    try {
      const cues = cleanCues(parseImsc(message.text));
      log(`Japanese track${message.track.cc ? ' (CC)' : ''}: ${cues.length} lines`);
      useOverlay.setState((s) => ({ cues, index: -1, english: alignEnglish(cues, s.englishCues) }));
      hideNativeCaptions(cues.length > 0);
      follow();
      const forVideo = videoId;
      const epoch = readEpoch;
      const started = performance.now();
      void readTrack(cues, false, () => videoId === forVideo && readEpoch === epoch && on() && siteTrackWanted()).then(() => log(`words read in ${Math.round(performance.now() - started)} ms`));
    } catch (e) {
      const text = e instanceof SubtitleError ? e.message : 'This track could not be read.';
      useOverlay.setState({ status: { kind: 'error', message: text } });
    }
  });

  // Netflix is a single-page app with no navigation event of its own: the URL is checked every second.
  ctx.setInterval(onNavigate, 1000);
  ctx.addEventListener(window, 'popstate', onNavigate);
  // The on / off setting first, so nothing is asked of the player when the learner has the overlay off.
  void loadEnabled();

  const follow = () => {
    const { cues, index } = useOverlay.getState();
    if (!cues.length) return;
    const v = video();
    const next = v ? cueIndexAt(cues, v.currentTime * 1000) : -1;
    if (next !== index) useOverlay.setState({ index: next });
  };
  // Every frame while the tab is shown; the video's own events (which don't bubble, hence capture) keep it right when
  // frames are throttled, and after a seek or a pause.
  const frame = () => {
    if (!ctx.isValid) return;
    follow();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  for (const type of ['timeupdate', 'seeked', 'play', 'pause'] as const) ctx.addEventListener(document, type, follow, { capture: true });
  ctx.onInvalidated(() => {
    hideNativeCaptions(false);
    setPlayer(null);
  });
}

const HIDE_ID = 'onigi-reader-hide-captions';

/** Nothing English yet (a new video, or turned off). */
const NO_ENGLISH = { englishTrack: null, englishCues: [], english: [] };

/** Netflix's own captions stay as the learner set them, but aren't drawn under ours. */
function hideNativeCaptions(hide: boolean): void {
  const existing = document.getElementById(HIDE_ID);
  if (!hide) return existing?.remove();
  if (existing) return;
  const style = document.createElement('style');
  style.id = HIDE_ID;
  style.textContent = '.player-timedtext { visibility: hidden !important; }';
  document.head.append(style);
}
