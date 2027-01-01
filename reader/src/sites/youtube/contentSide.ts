import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import { parseJson3 } from '../../subtitles/json3';
import { YOUTUBE } from '../registry';
import { songDeps } from '../shared/lrclibClient';
import { post } from '../shared/messages';
import { startVideoSite, type CaptionEvent, type VideoAdapter } from '../shared/videoSite';
import { BRIDGE, isEnglishCode, isJapaneseCode, pickEnglish, pickJapanese, readFromPage, videoIdOf, type ToPage } from './bridge';
import { startColumnWidth } from './columnWidth';
import { createYouTubeSongController } from './songController';

const send = (kind: ToPage['kind'], videoId: string) => post(BRIDGE, 'content', { kind, videoId });

export function readCaption(data: unknown): CaptionEvent | null {
  const m = readFromPage(data);
  if (!m) return null;
  const { videoId } = m;
  if (m.kind === 'video') {
    const { title, author, lengthSeconds, category, musicVideoType, live } = m;
    return { videoId, kind: 'video', live: live === true, info: { title, author, lengthSeconds, category, musicVideoType } };
  }
  if (m.kind === 'tracks')
    return {
      videoId,
      kind: 'tracks',
      names: m.tracks.map((t) => t.languageCode + (t.asr ? ' (auto)' : '')),
      japanese: pickJapanese(m.tracks) !== null,
      manualJapanese: m.tracks.some((t) => isJapaneseCode(t.languageCode) && !t.asr),
      english: pickEnglish(m.tracks) !== null,
    };
  if (isEnglishCode(m.languageCode) && !m.asr) return { videoId, kind: 'english', text: m.text };
  return isJapaneseCode(m.languageCode) ? { videoId, kind: 'japanese', auto: m.asr, text: m.text } : null;
}

/** YouTube's adapter: the watch page, the captions its player downloads, and lyrics for music videos. */
export function youtubeAdapter(songs?: VideoAdapter['songs']): VideoAdapter {
  const moviePlayer = () => document.getElementById('movie_player');
  return {
    site: YOUTUBE,
    video: () => moviePlayer()?.querySelector('video') ?? null,
    videoId: () => videoIdOf(location.href),
    title: () => (document.querySelector('ytd-watch-metadata h1')?.textContent ?? document.title.replace(/ - YouTube$/, '')).trim(),
    // The channel is the show: its name under the video (the owner row of the watch page).
    show: () => document.querySelector('ytd-watch-metadata #owner ytd-channel-name a, #owner #channel-name a')?.textContent?.trim().slice(0, 60) || null,
    adShowing: () => moviePlayer()?.classList.contains('ad-showing') ?? false,
    // The container and everything in it: a caption window drawn afresh (after the player is resized, as when the
    // transcript opens) with a visibility of its own would otherwise show through for a moment.
    captionCss:
      '#movie_player .ytp-caption-window-container, #movie_player .ytp-caption-window-container * { visibility: hidden !important; opacity: 0 !important; }',
    navigationEvent: 'yt-navigate-finish',
    captions: {
      read: readCaption,
      ask: (videoId) => {
        send('hello', videoId);
        send('japanese', videoId);
      },
      release: (videoId) => send('restore', videoId),
      parse: parseJson3,
    },
    songs,
  };
}

export function startYouTube(ctx: ContentScriptContext): void {
  startColumnWidth(ctx);
  // Music videos: the lyrics of the song (LRCLIB, or the learner's own file). The video's own Japanese captions stay
  // the overlay's (docs/pc-reader.md 4.6).
  startVideoSite(ctx, youtubeAdapter(createYouTubeSongController(songDeps((...args) => console.info('[Onigi Reader]', ...args)))));
}
