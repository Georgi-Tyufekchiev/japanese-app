import { defineContentScript } from 'wxt/utils/define-content-script';

import { mountOverlay } from '../../src/overlay/mount';
import { YOUTUBE_MATCHES } from '../../src/sites/youtube/bridge';
import { startYouTube } from '../../src/sites/youtube/contentSide';
import lyricsPlayerCss from './lyrics-player.css?inline';
import lyricsSideCss from './lyrics-side.css?inline';

const moviePlayer = () => document.getElementById('movie_player');

/** The overlay on YouTube (docs/pc-reader.md 6.1): in closed shadow roots, inside the player where it follows full screen. */
export default defineContentScript({
  matches: YOUTUBE_MATCHES,
  cssInjectionMode: 'manual',
  async main(ctx) {
    startYouTube(ctx);
    await mountOverlay(ctx, {
      line: { anchor: '#movie_player' },
      // In the control bar beside CC and the settings: it hides with the controls.
      button: { anchor: '#movie_player .ytp-right-controls', append: 'first' },
      // At the top of the column of recommendations (they stay below it: hiding them makes YouTube rearrange the page).
      // The full path: a bare #secondary also matches the loading skeleton's.
      panel: { anchor: 'ytd-watch-flexy #secondary-inner', append: 'first', fitTo: moviePlayer, least: 320 },
      // A music video's lyrics: beside the video, above the transcript (which gives way to them), and over the video in
      // full screen. The same component in two places; each shows only where it belongs.
      lyrics: [
        { name: 'onigi-lyrics', anchor: 'ytd-watch-flexy #secondary-inner', append: 'first', videoLine: true, css: [lyricsSideCss] },
        { name: 'onigi-lyrics-player', anchor: '#movie_player', where: 'player', css: [lyricsPlayerCss] },
      ],
    });
  },
});
