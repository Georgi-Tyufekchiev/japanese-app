import { createRoot } from 'react-dom/client';

import overlayCss from '../../entrypoints/youtube.content/style.css?inline';
import pageCss from '../../entrypoints/anypage.content/style.css?inline';
import grammarCss from '../overlay/grammar.css?inline';
import mineCss from '../overlay/mine.css?inline';
import baseCss from '../ui/base.css?inline';
import overlayThemeCss from '../ui/overlay-theme.css?inline';
import { PagePopup } from './PagePopup';

/**
 * The word's card on a page we don't own (any web page) or do (the text reader): a closed shadow root on <html> with the
 * overlay's popup styles as an adopted stylesheet (a page's CSP cannot block it). Returns the host, which the text walks
 * skip, and what takes it away.
 */
export function mountCard(): { host: HTMLElement; dispose(): void } {
  const host = document.createElement('onigi-reader-card');
  const shadow = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync([overlayThemeCss, baseCss, overlayCss, grammarCss, mineCss, pageCss].join('\n'));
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
  return {
    host,
    dispose() {
      root.unmount();
      host.remove();
    },
  };
}
