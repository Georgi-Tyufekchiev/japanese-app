import { defineContentScript } from 'wxt/utils/define-content-script';

import { mountOverlay } from '../../src/overlay/mount';
import { NETFLIX_MATCHES } from '../../src/sites/netflix/bridge';
import { startNetflix } from '../../src/sites/netflix/contentSide';
import controlCss from './control.css?inline';
import panelCss from './panel.css?inline';
import css from './style.css?inline';

/**
 * The overlay on Netflix (docs/pc-reader.md 4.1.1): the same line, popup, button and transcript as on YouTube, inside
 * Netflix's player, so they follow full screen. Netflix has no column beside the video, so the transcript is a drawer
 * over the right of the picture.
 */
export default defineContentScript({
  matches: NETFLIX_MATCHES,
  cssInjectionMode: 'manual',
  async main(ctx) {
    startNetflix(ctx);
    await mountOverlay(ctx, {
      line: { anchor: '[data-uia="player"]', css: [css] },
      // Before Netflix's audio and subtitles button. The control bar only exists while the controls show, so it is
      // mounted again each time they appear.
      button: { anchor: '[data-uia="controls-standard"] div:has(> button[data-uia="control-audio-subtitle"])', append: 'before', css: [controlCss] },
      // The drawer's host is placed by the CSS (between Netflix's back button and its control bar): the panel fills it.
      panel: { anchor: '[data-uia="player"]', css: [panelCss] },
    });
  },
});
