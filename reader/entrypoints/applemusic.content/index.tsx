import { defineContentScript } from 'wxt/utils/define-content-script';

import { mountOverlay } from '../../src/overlay/mount';
import { APPLE_MATCHES } from '../../src/sites/applemusic/bridge';
import { startAppleMusic } from '../../src/sites/applemusic/contentSide';
import controlCss from './control.css?inline';
import lineCss from './line.css?inline';
import css from './style.css?inline';

/** The overlay on Apple Music (docs/pc-reader.md 4.6.1): the lyrics column, the 鬼 button and the keys. */
export default defineContentScript({
  matches: APPLE_MATCHES,
  cssInjectionMode: 'manual',
  async main(ctx) {
    startAppleMusic(ctx);
    await mountOverlay(ctx, {
      music: true,
      line: { anchor: 'body', css: [lineCss] },
      button: { anchor: 'body', css: [controlCss] },
      // Apple's own lyrics pane is hidden while ours is shown: ours takes its place.
      lyrics: [{ name: 'onigi-lyrics', anchor: 'body', css: [css], dark: true, hides: '[data-testid="lyrics-sidebar"]' }],
    });
  },
});
