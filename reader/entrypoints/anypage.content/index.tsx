import { createRoot } from 'react-dom/client';
import { defineContentScript } from 'wxt/utils/define-content-script';

import { isLoaded, pointerFromBootstrap, startAnyPage } from '../../src/anypage/page';
import { PagePopup } from '../../src/anypage/PagePopup';
import grammarCss from '../../src/overlay/grammar.css?inline';
import mineCss from '../../src/overlay/mine.css?inline';
import overlayCss from '../youtube.content/style.css?inline';
import css from './style.css?inline';

/**
 * "Any page" (docs/pc-sources.md V6): Shift + hover on Japanese text opens the word popup, and the toolbar popup can
 * underline the page. Loaded by the bootstrap on the first Shift, or by the toolbar popup; never in the manifest (10.1).
 * The card lives in a closed shadow root on the page's <html>, with its styles as an adopted stylesheet (a page's CSP
 * cannot block it), and the page's own markup is never changed.
 */
export default defineContentScript({
  registration: 'runtime',
  // The CSS goes into the shadow root as text: no web-accessible file a site could use to detect the extension (10.1).
  cssInjectionMode: 'manual',
  main(ctx) {
    // Once per frame (the bootstrap and the toolbar popup may both ask); a frame's card sits in that frame.
    if (isLoaded()) return;
    const host = document.createElement('onigi-reader-card');
    const shadow = host.attachShadow({ mode: 'closed' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync([overlayCss, grammarCss, mineCss, css].join('\n'));
    shadow.adoptedStyleSheets = [sheet];
    const container = document.createElement('div');
    container.className = 'onigi-root';
    // Clicks on the card are ours: the page must not also act on them (a modal that closes on an outside click).
    for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerup', 'contextmenu', 'wheel'])
      container.addEventListener(type, (event) => event.stopPropagation());
    shadow.append(container);
    document.documentElement.append(host);
    const root = createRoot(container);
    root.render(<PagePopup />);
    ctx.onInvalidated(() => {
      root.unmount();
      host.remove();
    });
    startAnyPage(ctx, host, pointerFromBootstrap());
  },
});
