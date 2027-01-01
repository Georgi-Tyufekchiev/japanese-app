import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import { parseImsc } from '../../subtitles/imsc';
import { NETFLIX } from '../registry';
import { post, type Unmarked } from '../shared/messages';
import { startVideoSite, type CaptionEvent, type VideoAdapter } from '../shared/videoSite';
import { BRIDGE, describeTitle, imageOnly, isEnglish, isJapanese, pickEnglish, pickJapanese, readFromPage, videoIdOf, type NetflixTitle, type ToPage } from './bridge';

/** The message for a title whose Japanese subtitles are pictures (docs/pc-reader.md 6.6). */
export const IMAGE_TRACK_MESSAGE = 'Japanese subtitles are images here: drop a subtitle file on the video';

const send = (message: Unmarked<ToPage>) => post(BRIDGE, 'content', message);

/**
 * Netflix's adapter: the player is reached through the page script, because Netflix's playback breaks when the video's
 * own time is written.
 */
export function netflixAdapter(): VideoAdapter {
  const videoId = () => videoIdOf(location.href);
  let named: (NetflixTitle & { videoId: string }) | null = null;
  const title = () => (named && named.videoId === videoId() ? describeTitle(named) : null);
  const control = (kind: 'play' | 'pause') => {
    const id = videoId();
    if (id) send({ kind, videoId: id });
  };

  const read = (data: unknown): CaptionEvent | null => {
    const m = readFromPage(data);
    if (!m) return null;
    const id = m.videoId;
    if (m.kind === 'title') {
      named = m;
      return null;
    }
    if (m.kind === 'tracks') {
      const japanese = pickJapanese(m.tracks) !== null;
      return {
        videoId: id,
        kind: 'tracks',
        names: m.tracks.map((t) => t.language + (t.cc ? ' (CC)' : '') + (t.forced ? ' (forced)' : '') + (t.image ? ' (image)' : '')),
        japanese,
        manualJapanese: japanese,
        english: pickEnglish(m.tracks) !== null,
        ...(imageOnly(m.tracks) ? { problem: IMAGE_TRACK_MESSAGE } : {}),
      };
    }
    if (isEnglish(m.track)) return { videoId: id, kind: 'english', text: m.text };
    return isJapanese(m.track) ? { videoId: id, kind: 'japanese', auto: false, text: m.text } : null;
  };

  return {
    site: NETFLIX,
    video: () => document.querySelector<HTMLVideoElement>('[data-uia="video-canvas"] video') ?? document.querySelector('video'),
    videoId,
    title: () => title()?.title ?? document.title.replace(/\s*\|\s*Netflix$/, '').trim(),
    show: () => title()?.show ?? null,
    seek: (seconds) => {
      const id = videoId();
      if (id) send({ kind: 'seek', videoId: id, ms: seconds * 1000 });
    },
    play: () => control('play'),
    pause: () => control('pause'),
    captionCss: '.player-timedtext { visibility: hidden !important; }',
    captions: { read, ask: (id) => send({ kind: 'japanese', videoId: id }), parse: parseImsc },
  };
}

export function startNetflix(ctx: ContentScriptContext): void {
  startVideoSite(ctx, netflixAdapter());
}
