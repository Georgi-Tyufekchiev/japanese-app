import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import { useOverlay } from '../../overlay/store';
import { parseJson3 } from '../../subtitles/json3';
import { cueIndexAt } from '../../subtitles/timing';
import { SubtitleError } from '../../subtitles/types';
import { BRIDGE, pickJapanese, readFromPage, videoIdOf, type ToPage } from './bridge';

/**
 * The YouTube adapter's content-script half (docs/pc-reader.md 6.6): follows the single-page navigation, asks the
 * page side for the Japanese track, parses what the player downloaded and follows the video's clock. Ads play in
 * the same <video>, so no line shows while one does.
 */
export function startYouTube(ctx: ContentScriptContext): void {
  let videoId: string | null = null;
  const log = (...args: unknown[]) => console.info('[Onigi Reader]', ...args);
  log('content script started');
  const send = (kind: ToPage['kind']) =>
    videoId && window.postMessage({ bridge: BRIDGE, from: 'content', kind, videoId } satisfies ToPage, location.origin);

  const onNavigate = () => {
    const next = videoIdOf(location.href);
    if (next === videoId) return;
    videoId = next;
    hideNativeCaptions(false);
    useOverlay.setState({ status: next ? { kind: 'waiting' } : { kind: 'idle' }, cues: [], index: -1 });
    if (!next) return;
    log('video', next);
    send('hello');
    send('japanese');
  };

  ctx.addEventListener(window, 'message', (event) => {
    if (event.source !== window) return;
    const message = readFromPage(event.data);
    if (!message || message.videoId !== videoId) return;
    if (message.kind === 'tracks') {
      log('tracks', message.tracks.map((t) => t.languageCode + (t.asr ? ' (auto)' : '')).join(', ') || 'none');
      if (!pickJapanese(message.tracks)) useOverlay.setState({ status: { kind: 'no-japanese', tracks: message.tracks.length } });
      return;
    }
    if (message.languageCode !== 'ja' && !message.languageCode.startsWith('ja-')) return;
    try {
      const cues = parseJson3(message.text);
      log(`Japanese track${message.asr ? ' (auto-generated)' : ''}: ${cues.length} lines`);
      useOverlay.setState({ status: { kind: 'loaded', lines: cues.length, asr: message.asr }, cues, index: -1 });
      hideNativeCaptions(cues.length > 0);
      follow();
    } catch (e) {
      const text = e instanceof SubtitleError ? e.message : 'This track could not be read.';
      useOverlay.setState({ status: { kind: 'error', message: text } });
    }
  });

  // YouTube's own navigation event, plus the URL as a fallback if it is ever renamed.
  ctx.addEventListener(document, 'yt-navigate-finish' as keyof DocumentEventMap, onNavigate);
  ctx.setInterval(onNavigate, 1000);
  onNavigate();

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
  ctx.onInvalidated(() => hideNativeCaptions(false));
}

const HIDE_ID = 'onigi-reader-hide-captions';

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
