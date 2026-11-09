import { createRoot } from 'react-dom/client';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';
import { defineContentScript } from 'wxt/utils/define-content-script';

import { ControlButton } from '../../src/overlay/ControlButton';
import { Overlay } from '../../src/overlay/Overlay';
import { Panel } from '../../src/overlay/Panel';
import grammarCss from '../../src/overlay/grammar.css?inline';
import mineCss from '../../src/overlay/mine.css?inline';
import baseCss from '../../src/ui/base.css?inline';
import overlayThemeCss from '../../src/ui/overlay-theme.css?inline';
import { NETFLIX_MATCHES } from '../../src/sites/netflix/bridge';
import { startNetflix } from '../../src/sites/netflix/contentSide';
import { watchPageTheme } from '../../src/sites/youtube/pageTheme';
import controlCss from '../youtube.content/control.css?inline';
import panelCss from '../youtube.content/panel.css?inline';
import css from '../youtube.content/style.css?inline';
import netflixControlCss from './control.css?inline';
import netflixPanelCss from './panel.css?inline';
import netflixCss from './style.css?inline';

/**
 * The overlay on Netflix (docs/pc-reader.md 4.1.1): the same line, popup, button and transcript as on YouTube, in
 * closed shadow roots inside Netflix's player, so they follow full screen. Netflix has no column beside the video, so
 * the transcript is a drawer over the right of the picture.
 */
export default defineContentScript({
  matches: NETFLIX_MATCHES,
  // The CSS goes into the shadow root as text: no web-accessible file a site could use to detect the extension (10.1).
  cssInjectionMode: 'manual',
  async main(ctx) {
    startNetflix(ctx);
    ctx.onInvalidated(watchPageTheme());
    // Clicks on what is ours: Netflix must not also play, pause or show its controls on them.
    const keepClicks = (container: HTMLElement) => {
      for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'contextmenu', 'wheel'])
        container.addEventListener(type, (event) => event.stopPropagation());
    };

    const ui = await createShadowRootUi(ctx, {
      name: 'onigi-overlay',
      css: [overlayThemeCss, baseCss, css, netflixCss, grammarCss, mineCss].join('\n'),
      mode: 'closed',
      position: 'inline',
      anchor: '[data-uia="player"]',
      append: 'last',
      onMount(container) {
        container.className = 'onigi-root';
        keepClicks(container);
        const root = createRoot(container);
        root.render(<Overlay />);
        return root;
      },
      onRemove: (root) => root?.unmount(),
    });
    ui.autoMount();

    // The button sits before Netflix's audio and subtitles button. Netflix's control bar only exists while the controls
    // show, so it is mounted again each time they appear.
    const control = await createShadowRootUi(ctx, {
      name: 'onigi-control',
      css: [overlayThemeCss, controlCss, netflixControlCss].join('\n'),
      mode: 'closed',
      position: 'inline',
      anchor: '[data-uia="controls-standard"] div:has(> button[data-uia="control-audio-subtitle"])',
      append: 'before',
      onMount(container) {
        keepClicks(container);
        const root = createRoot(container);
        root.render(<ControlButton />);
        return root;
      },
      onRemove: (root) => root?.unmount(),
    });
    control.autoMount();

    const panel = await createShadowRootUi(ctx, {
      name: 'onigi-panel',
      css: [overlayThemeCss, baseCss, panelCss, netflixPanelCss, grammarCss, mineCss].join('\n'),
      mode: 'closed',
      position: 'inline',
      anchor: '[data-uia="player"]',
      append: 'last',
      onMount(container) {
        keepClicks(container);
        // The drawer's host is placed by the CSS (between Netflix's back button and its control bar): the panel fills it.
        const host = (container.getRootNode() as ShadowRoot).host;
        const root = createRoot(container);
        root.render(<Panel fitTo={() => host} />);
        return root;
      },
      onRemove: (root) => root?.unmount(),
    });
    panel.autoMount();
  },
});
