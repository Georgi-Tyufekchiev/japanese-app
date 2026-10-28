import { createRoot } from 'react-dom/client';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';
import { defineContentScript } from 'wxt/utils/define-content-script';

import { Overlay } from '../../src/overlay/Overlay';
import { Panel } from '../../src/overlay/Panel';
import { YOUTUBE_MATCHES } from '../../src/sites/youtube/bridge';
import { startYouTube } from '../../src/sites/youtube/contentSide';
import panelCss from './panel.css?inline';
import css from './style.css?inline';

/** The overlay on YouTube (docs/pc-reader.md 6.1): in a closed shadow root inside the player, so it follows full screen. */
export default defineContentScript({
  matches: YOUTUBE_MATCHES,
  // The CSS goes into the shadow root as text: no web-accessible file a site could use to detect the extension (10.1).
  cssInjectionMode: 'manual',
  async main(ctx) {
    startYouTube(ctx);
    const ui = await createShadowRootUi(ctx, {
      name: 'onigi-overlay',
      css,
      mode: 'closed',
      position: 'inline',
      anchor: '#movie_player',
      append: 'last',
      onMount(container) {
        container.className = 'onigi-root';
        // Clicks on the line and the popup are ours: YouTube must not also play, pause or open its menu on them.
        for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'contextmenu', 'wheel'])
          container.addEventListener(type, (event) => event.stopPropagation());
        const root = createRoot(container);
        root.render(<Overlay />);
        return root;
      },
      onRemove: (root) => root?.unmount(),
    });
    ui.autoMount();

    // The transcript, at the top of the column of recommendations (they stay below it: hiding them makes YouTube
    // rearrange the page). The full path: a bare #secondary also matches the loading skeleton's.
    const panel = await createShadowRootUi(ctx, {
      name: 'onigi-panel',
      css: panelCss,
      mode: 'closed',
      position: 'inline',
      anchor: 'ytd-watch-flexy #secondary-inner',
      append: 'first',
      onMount(container) {
        const root = createRoot(container);
        root.render(<Panel />);
        return root;
      },
      onRemove: (root) => root?.unmount(),
    });
    panel.autoMount();
  },
});
