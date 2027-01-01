import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import { startClips } from '../../clips/recorder';
import { clearLyrics } from '../../lyrics/load';
import { useLyrics } from '../../lyrics/store';
import { loadSongsPanel, useSongsUi } from '../../lyrics/ui';
import { loadEnabled } from '../../overlay/enabled';
import { loadEnglish } from '../../overlay/english';
import { startKeys } from '../../overlay/keys';
import { loadPanel } from '../../overlay/panelState';
import { player, setPlayer } from '../../overlay/player';
import { useOverlay, type OverlayStatus } from '../../overlay/store';
import { resetFile, restoreRemembered, siteTrackWanted, startSubtitleFiles } from '../../overlay/subtitleFile';
import { loadFurigana, readTrack } from '../../overlay/track';
import { startWatchRecorder } from '../../overlay/watchRecorder';
import { cleanCues } from '../../subtitles/clean';
import { alignEnglish, cleanEnglish } from '../../subtitles/english';
import { cueIndexAt } from '../../subtitles/timing';
import { SubtitleError, type Cue } from '../../subtitles/types';
import type { SiteInfo } from '../registry';
import type { VideoInfo } from '../youtube/song';

/**
 * The overlay on a site with a video (docs/pc-reader.md 6.6): everything a content script does that is the same on
 * every such site. An adapter says where the video is, what it is called and how its captions arrive; without
 * `captions` the site still gets the button, the transcript, the keys and the learner's own subtitle file.
 */
export interface VideoAdapter {
  site: SiteInfo;
  /** The page's <video>; null when there is none yet. */
  video(): HTMLVideoElement | null;
  /** The id of what the page is showing, from its address; null on a page without a video. */
  videoId(): string | null;
  title(): string;
  /** The channel or series: "Save to…" remembers per show. */
  show(): string | null;
  /**
   * The player's clock, in seconds of the programme, and how to move it. Leave both out only where writing the video's
   * own time works and that time is the programme's (some players stitch streams, or break when it is written).
   */
  now?(): number;
  seek?(seconds: number): void;
  /** Play and pause through the site's player, where the <video>'s own break it. */
  play?(): void;
  pause?(): void;
  /** An ad is playing in the video: no line shows while one does. */
  adShowing?(): boolean;
  /** The site's own captions, hidden while our lines are on screen. */
  captionCss?: string;
  /** The event the site fires when it changes page; the address is checked every second as well. */
  navigationEvent?: string;
  captions?: CaptionSource;
  /** Lyrics for music videos. */
  songs?: {
    onVideo(videoId: string | null): void;
    onInfo(videoId: string, info: VideoInfo): void;
    onTracks(videoId: string, hasManualJapanese: boolean): void;
    dispose(): void;
  };
}

/** What a site's page script reports, once the adapter has checked and read it. */
export type CaptionEvent = { videoId: string } & (
  | { kind: 'video'; info: VideoInfo; live: boolean }
  | {
      kind: 'tracks';
      /** For the log. */
      names: string[];
      japanese: boolean;
      /** Japanese made by people (auto-generated captions don't stand in the way of a song's lyrics). */
      manualJapanese: boolean;
      english: boolean;
      /** Why there is nothing to read although there are tracks (pictures of text). */
      problem?: string;
    }
  | { kind: 'japanese'; text: string; auto: boolean }
  | { kind: 'english'; text: string }
);

export interface CaptionSource {
  /** A message on the window as an event; null for anything else, a fake of the wrong shape included. */
  read(data: unknown): CaptionEvent | null;
  /** Asks the page script for this video's Japanese track (again, after a failure). */
  ask(videoId: string): void;
  /** Puts the player's captions back as the learner had them (the overlay was turned off). */
  release?(videoId: string): void;
  /** The track file's lines. */
  parse(text: string): Cue[];
}

/** How long a track may take to arrive before the learner is told it didn't (the page scripts give up sooner). */
export const LOAD_WAIT_MS = 25_000;
export const LOAD_FAILED = 'Japanese subtitles didn’t load';
export const LIVE_NOTE = 'No Japanese subtitles on this live stream';
export const FILE_ONLY_NOTE = 'No subtitles yet: drop a subtitle file on the video';

const HIDE_ID = 'onigi-reader-hide-captions';

/** Nothing of the last video is left (a new one, or turned off). */
const cleared = (status: OverlayStatus) =>
  useOverlay.setState({ status, cues: [], lines: [], knowledge: {}, index: -1, popup: null, explained: null, englishTrack: null, englishCues: [], english: [] });

export function startVideoSite(ctx: ContentScriptContext, adapter: VideoAdapter): void {
  const { site, captions, songs } = adapter;
  const log = (...args: unknown[]) => console.info('[Onigi Reader]', ...args);
  let videoId: string | null = null;
  // Bumped when the overlay is switched off, so a read still going for the same video stops (and stays stopped).
  let readEpoch = 0;
  let live = false;
  /** How long the line has been waited for, not counting ads. */
  let waited = 0;
  log('content script started', site.id);
  void loadFurigana();
  void loadPanel();
  void loadEnglish();
  if (songs) void loadSongsPanel();
  startKeys(ctx);
  startWatchRecorder(ctx);

  const video = () => adapter.video();
  const now = () => adapter.now?.() ?? video()?.currentTime ?? 0;
  const ad = () => adapter.adShowing?.() ?? false;
  setPlayer({
    paused: () => video()?.paused ?? true,
    pause: () => (adapter.pause ? adapter.pause() : video()?.pause()),
    play: () => (adapter.play ? adapter.play() : void video()?.play().catch(() => undefined)),
    time: () => now() * 1000,
    seek: (ms) => {
      const seconds = Math.max(0, ms) / 1000;
      if (adapter.seek) return adapter.seek(seconds);
      const v = video();
      if (v) v.currentTime = seconds;
    },
    source: () => ({ site: site.id, kind: site.sourceKind, videoId: adapter.videoId(), title: adapter.title().slice(0, 200), show: adapter.show() }),
  });
  // The sound of each line, kept when the line is mined (docs/pc-reader.md 4.7); not from an encrypted video.
  if (site.clips) startClips(ctx, { video, adShowing: ad });
  // A subtitle file the learner gives takes the place of the site's own track (docs/pc-sources.md).
  startSubtitleFiles(ctx, {
    video,
    restore: () => {
      videoId = null;
      onNavigate();
    },
  });

  // The site's captions stay out of sight while our lines are on screen, and from the moment a song's lyrics are looked
  // for: a player turns a track on for a moment to download it, which would show through each time.
  const hideCaptions = () => {
    const hide =
      useOverlay.getState().enabled === true &&
      (useOverlay.getState().cues.length > 0 || useLyrics.getState().song !== null || useSongsUi.getState().status.kind === 'waiting');
    const style = document.getElementById(HIDE_ID);
    if (!hide) return style?.remove();
    if (style || !adapter.captionCss) return;
    const added = document.createElement('style');
    added.id = HIDE_ID;
    added.textContent = adapter.captionCss;
    document.head.append(added);
  };
  const unsubscribeHide = [
    useOverlay.subscribe((s, p) => (s.cues !== p.cues || s.enabled !== p.enabled) && hideCaptions()),
    useLyrics.subscribe((s, p) => s.song !== p.song && hideCaptions()),
    useSongsUi.subscribe((s, p) => s.status.kind !== p.status.kind && hideCaptions()),
  ];

  const on = () => useOverlay.getState().enabled === true;
  const waiting = () => {
    waited = 0;
    useOverlay.setState({ status: { kind: 'waiting' } });
  };
  const onNavigate = () => {
    const next = adapter.videoId();
    if (next === videoId) return;
    videoId = next;
    live = false;
    waited = 0;
    songs?.onVideo(next && on() ? next : null);
    resetFile();
    const enabled = useOverlay.getState().enabled;
    // Until the setting is read, nothing shows (no "off" mark flashing by).
    const status: OverlayStatus =
      !next || enabled === null ? { kind: 'idle' } : !enabled ? { kind: 'off' } : captions ? { kind: 'waiting' } : { kind: 'note', message: FILE_ONLY_NOTE };
    cleared(status);
    // Off (or not read yet): nothing is turned on; the site stays as the learner left it.
    if (!next || !on()) return;
    log('video', next);
    captions?.ask(next);
    void restoreRemembered();
  };

  // Turned off: the line goes and the site's captions are put back. Turned on: the current video starts again.
  const unsubscribe = useOverlay.subscribe((state, previous) => {
    if (state.enabled === previous.enabled) return;
    if (state.enabled === false) {
      readEpoch += 1;
      if (videoId) captions?.release?.(videoId);
      songs?.onVideo(null);
      resetFile();
      cleared(videoId ? { kind: 'off' } : { kind: 'idle' });
      log('turned off');
    } else if (state.enabled === true) {
      videoId = null;
      onNavigate();
    }
  });
  ctx.onInvalidated(() => {
    unsubscribe();
    unsubscribeHide.forEach((u) => u());
  });

  /** Nothing arrived: say so, with a way to ask again. */
  ctx.setInterval(() => {
    const { status } = useOverlay.getState();
    if (status.kind !== 'waiting' || !videoId || !on() || ad() || useLyrics.getState().song || useSongsUi.getState().status.kind === 'waiting') return;
    waited += 1000;
    if (waited < LOAD_WAIT_MS) return;
    const id = videoId;
    useOverlay.setState({
      status: {
        kind: 'error',
        message: LOAD_FAILED,
        retry: () => {
          waiting();
          captions?.ask(id);
        },
      },
    });
  }, 1000);

  const follow = () => {
    const { cues, index } = useOverlay.getState();
    // Lyrics follow the music on their own clock (the panel reads it with the song's timing correction).
    if (!cues.length || useLyrics.getState().song) return;
    const next = !video() || ad() ? -1 : cueIndexAt(cues, player()!.time());
    if (next !== index) useOverlay.setState({ index: next });
  };

  const onEvent = (event: CaptionEvent, source: CaptionSource) => {
    if (event.kind === 'video') {
      live = event.live;
      songs?.onInfo(event.videoId, event.info);
      return;
    }
    if (event.kind === 'tracks') {
      songs?.onTracks(event.videoId, event.manualJapanese);
      log('tracks', event.names.join(', ') || 'none');
      useOverlay.setState({ englishTrack: event.english });
      if (!siteTrackWanted()) return;
      if (event.problem) useOverlay.setState({ status: { kind: 'error', message: event.problem } });
      else if (!event.japanese)
        useOverlay.setState({ status: live ? { kind: 'note', message: LIVE_NOTE } : { kind: 'no-japanese', tracks: event.names.length } });
      return;
    }
    if (event.kind === 'english') {
      try {
        const englishCues = cleanEnglish(source.parse(event.text));
        log(`English track: ${englishCues.length} lines`);
        useOverlay.setState((s) => ({ englishTrack: true, englishCues, english: alignEnglish(s.cues, englishCues) }));
      } catch {
        // No English line, the rest works.
      }
      return;
    }
    // The song's lyrics are on screen: a captions track (auto-generated, usually) must not replace them.
    if (useLyrics.getState().song || !siteTrackWanted()) return;
    try {
      const cues = cleanCues(source.parse(event.text));
      log(`Japanese track${event.auto ? ' (auto-generated)' : ''}: ${cues.length} lines`);
      useOverlay.setState((s) => ({ cues, index: -1, english: alignEnglish(cues, s.englishCues) }));
      follow();
      const forVideo = videoId;
      const epoch = readEpoch;
      const started = performance.now();
      void readTrack(cues, event.auto, () => videoId === forVideo && readEpoch === epoch && on() && siteTrackWanted()).then(() =>
        log(`words read in ${Math.round(performance.now() - started)} ms`),
      );
    } catch (e) {
      const message = e instanceof SubtitleError ? e.message : 'This track could not be read.';
      useOverlay.setState({ status: { kind: 'error', message, retry: () => (waiting(), source.ask(event.videoId)) } });
    }
  };
  if (captions)
    ctx.addEventListener(window, 'message', (message) => {
      if (message.source !== window) return;
      const event = captions.read(message.data);
      if (event && event.videoId === videoId && on()) onEvent(event, captions);
    });

  // The site's own navigation event where it has one, plus the address as a fallback (and for the sites without).
  if (adapter.navigationEvent) ctx.addEventListener(document, adapter.navigationEvent as keyof DocumentEventMap, onNavigate);
  ctx.addEventListener(window, 'popstate', onNavigate);
  ctx.setInterval(onNavigate, 1000);
  // The on / off setting first, so nothing is asked of the player when the learner has the overlay off; once read, the
  // subscription above starts the current video (or shows the off mark).
  void loadEnabled();

  // Every frame while the tab is shown, for lines that change on time; the video's own events (which don't bubble,
  // hence capture) keep it right when frames are throttled, and after a seek or a pause.
  const frame = () => {
    if (!ctx.isValid) return;
    follow();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  for (const type of ['timeupdate', 'seeked', 'play', 'pause'] as const) ctx.addEventListener(document, type, follow, { capture: true });
  ctx.onInvalidated(() => {
    songs?.dispose();
    clearLyrics();
    document.getElementById(HIDE_ID)?.remove();
    setPlayer(null);
  });
}
