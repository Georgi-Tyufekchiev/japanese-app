import { createRoot } from 'react-dom/client';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';
import { defineContentScript } from 'wxt/utils/define-content-script';

import lyricsCss from '../../src/lyrics/lyrics.css?inline';
import wordsCss from '../../src/lyrics/words.css?inline';
import grammarCss from '../../src/overlay/grammar.css?inline';
import mineCss from '../../src/overlay/mine.css?inline';
import baseCss from '../../src/ui/base.css?inline';
import overlayThemeCss from '../../src/ui/overlay-theme.css?inline';
import { APPLE_MATCHES } from '../../src/sites/applemusic/bridge';
import { AppleMusicPanel } from '../../src/sites/applemusic/AppleMusicPanel';
import { startAppleMusic } from '../../src/sites/applemusic/contentSide';
import panelCss from '../youtube.content/panel.css?inline';
import css from './style.css?inline';

/** The lyrics column on Apple Music (docs/pc-reader.md 4.6.1), in a closed shadow root on the page. */
export default defineContentScript({
  matches: APPLE_MATCHES,
  // The CSS goes into the shadow root as text: no web-accessible file a site could use to detect the extension (10.1).
  cssInjectionMode: 'manual',
  async main(ctx) {
    startAppleMusic(ctx);
    const ui = await createShadowRootUi(ctx, {
      name: 'onigi-lyrics',
      // The overlay's popup styles, the panel's, the lyrics', then this page's placement (later wins).
      css: [overlayThemeCss, baseCss, panelCss, grammarCss, mineCss, wordsCss, lyricsCss, css].join('\n'),
      mode: 'closed',
      position: 'inline',
      anchor: 'body',
      append: 'last',
      onMount(container) {
        container.className = 'onigi-root';
        // Clicks in the column are ours: Apple's page must not also act on them (a click on a line is a seek, not a play).
        for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'contextmenu', 'wheel', 'keydown'])
          container.addEventListener(type, (event) => event.stopPropagation());
        const root = createRoot(container);
        root.render(<AppleMusicPanel />);
        return root;
      },
      onRemove: (root) => root?.unmount(),
    });
    ui.autoMount();
  },
});
