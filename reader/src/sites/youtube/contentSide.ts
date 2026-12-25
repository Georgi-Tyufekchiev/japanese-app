import { browser } from 'wxt/browser';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import { clearLyricsActions, setLyricsActions } from '../../lyrics/actions';
import { clearLyrics, showLyrics } from '../../lyrics/load';
import { getSongMemory, setSongMemory } from '../../lyrics/memoryStore';
import { useLyrics } from '../../lyrics/store';
import { loadSongsPanel, useSongsUi } from '../../lyrics/ui';
import { setPlayer } from '../../overlay/player';
import { useOverlay } from '../../overlay/store';
import { loadEnabled } from '../../overlay/enabled';
import { loadEnglish } from '../../overlay/english';
import { startKeys } from '../../overlay/keys';
import { startWatchRecorder } from '../../overlay/watchRecorder';
import { startClips } from '../../clips/recorder';
import { loadPanel } from '../../overlay/panelState';
import { restoreRemembered, resetFile, siteTrackWanted, startSubtitleFiles } from '../../overlay/subtitleFile';
import { loadFurigana, readTrack } from '../../overlay/track';
import { cleanCues } from '../../subtitles/clean';
import { alignEnglish, cleanEnglish } from '../../subtitles/english';
import { parseJson3 } from '../../subtitles/json3';
import { cueIndexAt } from '../../subtitles/timing';
import { SubtitleError } from '../../subtitles/types';
import { LRCLIB_MESSAGE, type LrclibLyrics, type SongQuery } from '../lrclib';
import { startColumnWidth } from './columnWidth';
import { createYouTubeSongController } from './songController';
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
  void loadSongsPanel();
  void loadEnglish();
  startKeys(ctx);
  startColumnWidth(ctx);
  startWatchRecorder(ctx);
  const video = () => document.querySelector<HTMLVideoElement>('#movie_player video');
  // The sound of each line, kept when the line is mined (docs/pc-reader.md 4.7); not while an ad plays in the same video.
  startClips(ctx, { video, adShowing: () => document.querySelector('#movie_player')?.classList.contains('ad-showing') ?? false });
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
  // A subtitle file the learner gives takes the place of the site's own track (docs/pc-sources.md).
  startSubtitleFiles(ctx, {
    video,
    hideNative: hideNativeCaptions,
    restore: () => {
      videoId = null;
      onNavigate();
    },
  });
  const lrclib = async (query: SongQuery, fresh?: boolean): Promise<LrclibLyrics | null> => {
    try {
      return ((await browser.runtime.sendMessage({ type: LRCLIB_MESSAGE, ...query, ...(fresh ? { fresh: true } : {}) })) as LrclibLyrics | null) ?? null;
    } catch {
      return null;
    }
  };
  // Music videos: the lyrics of the song (LRCLIB, or the learner's own file), in the panel beside the video and in
  // full screen. The video's own Japanese captions stay the overlay's (docs/pc-reader.md 4.6).
  const songs = createYouTubeSongController({
    show: (parsed, song, isCurrent, offsetMs) => {
      log(`lyrics (${song.source}, ${parsed.timing} timing): ${parsed.lines.length} lines`);
      hideNativeCaptions(true);
      void showLyrics(parsed, song, isCurrent, offsetMs);
    },
    clear: clearLyrics,
    setStatus: (status) => useSongsUi.setState({ status }),
    lrclib,
    memory: { get: getSongMemory, set: (key, patch) => void setSongMemory(key, patch) },
    offerChanges: (offer) => (offer ? setLyricsActions(offer) : clearLyricsActions()),
    setTimeout: (run, ms) => setTimeout(run, ms),
    clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  });
  // YouTube's own captions stay out of sight from the moment lyrics are being looked for, through the whole song:
  // the page side turns a caption track on for a moment to download it and puts the learner's choice back (which
  // redraws the caption window), and without this the captions showed through each time until lyrics arrived.
  const lyricsHide = () => useLyrics.getState().song !== null || useSongsUi.getState().status.kind === 'waiting';
  const keepCaptionsHidden = () => {
    if (lyricsHide()) hideNativeCaptions(true);
    else if (useOverlay.getState().cues.length === 0) hideNativeCaptions(false);
  };
  const unsubscribeHide = [
    useLyrics.subscribe((s, p) => s.song !== p.song && keepCaptionsHidden()),
    useSongsUi.subscribe((s, p) => s.status.kind !== p.status.kind && keepCaptionsHidden()),
  ];
  ctx.onInvalidated(() => unsubscribeHide.forEach((u) => u()));
  const send = (kind: ToPage['kind']) =>
    videoId && window.postMessage({ bridge: BRIDGE, from: 'content', kind, videoId } satisfies ToPage, location.origin);

  const on = () => useOverlay.getState().enabled === true;
  // Bumped when the overlay is switched off, so a read still going for the same video stops (and stays stopped if it is switched on again).
  let readEpoch = 0;
  const onNavigate = () => {
    const next = videoIdOf(location.href);
    if (next === videoId) return;
    videoId = next;
    songs.onVideo(next && on() ? next : null);
    hideNativeCaptions(false);
    resetFile();
    const enabled = useOverlay.getState().enabled;
    // Until the setting is read, nothing shows (no "off" mark flashing by).
    const status = !next || enabled === null ? ({ kind: 'idle' } as const) : enabled ? ({ kind: 'waiting' } as const) : ({ kind: 'off' } as const);
    useOverlay.setState({ status, cues: [], lines: [], knowledge: {}, index: -1, popup: null, explained: null, ...NO_ENGLISH });
    // Off (or not read yet): nothing is turned on; YouTube stays as the learner left it.
    if (!next || !on()) return;
    log('video', next);
    send('hello');
    send('japanese');
    void restoreRemembered();
  };

  // Turned off: the line goes and YouTube's captions are put back. Turned on: the current video starts again.
  const unsubscribe = useOverlay.subscribe((state, previous) => {
    if (state.enabled === previous.enabled) return;
    if (state.enabled === false) {
      readEpoch += 1;
      send('restore');
      songs.onVideo(null);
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
    if (message.kind === 'video') {
      const { title, author, lengthSeconds, category, musicVideoType } = message;
      songs.onInfo(message.videoId, { title, author, lengthSeconds, category, musicVideoType });
      return;
    }
    if (message.kind === 'tracks') {
      songs.onTracks(message.videoId, message.tracks.some((t) => isJapaneseCode(t.languageCode) && !t.asr));
      log('tracks', message.tracks.map((t) => t.languageCode + (t.asr ? ' (auto)' : '')).join(', ') || 'none');
      useOverlay.setState({ englishTrack: pickEnglish(message.tracks) !== null });
      if (!pickJapanese(message.tracks) && siteTrackWanted()) useOverlay.setState({ status: { kind: 'no-japanese', tracks: message.tracks.length } });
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
    // The song's lyrics are on screen: a captions track (auto-generated, usually) must not replace them.
    if (useLyrics.getState().song || !siteTrackWanted()) return;
    try {
      const cues = cleanCues(parseJson3(message.text));
      log(`Japanese track${message.asr ? ' (auto-generated)' : ''}: ${cues.length} lines`);
      useOverlay.setState((s) => ({ cues, index: -1, english: alignEnglish(cues, s.englishCues) }));
      hideNativeCaptions(cues.length > 0);
      follow();
      const forVideo = videoId;
      const epoch = readEpoch;
      const started = performance.now();
      void readTrack(cues, message.asr, () => videoId === forVideo && readEpoch === epoch && on() && siteTrackWanted()).then(() =>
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
    // Lyrics follow the music on their own clock (the panel reads it with the song's timing correction).
    if (!cues.length || useLyrics.getState().song) return;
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
    songs.dispose();
    clearLyrics();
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
  // The container and everything in it: a caption window YouTube draws afresh (after the player is resized, as when the
  // transcript opens) with a visibility of its own would otherwise show through for a moment.
  style.textContent =
    '#movie_player .ytp-caption-window-container, #movie_player .ytp-caption-window-container * { visibility: hidden !important; opacity: 0 !important; }';
  document.head.append(style);
}
