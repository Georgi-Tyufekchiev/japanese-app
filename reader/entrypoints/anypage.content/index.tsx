import { defineContentScript } from 'wxt/utils/define-content-script';

import { mountCard } from '../../src/anypage/card';
import { isLoaded, pointerFromBootstrap, startAnyPage } from '../../src/anypage/page';

/**
 * "Any page" (docs/pc-sources.md V6): Shift + hover on Japanese text opens the word popup, and the toolbar popup can
 * underline the page. Loaded by the bootstrap on the first Shift, or by the toolbar popup; never in the manifest (10.1).
 * The card lives in a closed shadow root on the page's <html> (`mountCard`), and the page's own markup is never changed.
 */
export default defineContentScript({
  registration: 'runtime',
  // The CSS goes into the shadow root as text: no web-accessible file a site could use to detect the extension (10.1).
  cssInjectionMode: 'manual',
  main(ctx) {
    // Once per frame (the bootstrap and the toolbar popup may both ask); a frame's card sits in that frame.
    if (isLoaded()) return;
    const card = mountCard();
    ctx.onInvalidated(card.dispose);
    startAnyPage(ctx, card.host, pointerFromBootstrap());
  },
});
