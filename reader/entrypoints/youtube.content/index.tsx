import { createRoot } from 'react-dom/client';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';
import { defineContentScript } from 'wxt/utils/define-content-script';

import { Overlay } from '../../src/overlay/Overlay';
import { YOUTUBE_MATCHES } from '../../src/sites/youtube/bridge';
import { startYouTube } from '../../src/sites/youtube/contentSide';
import css from './style.css?inline';

/** The overlay on YouTube (docs/pc-reader.md 6.1): in a closed shadow root inside the player, so it follows full screen. */
export default defineContentScript({
  matches: YOUTUBE_MATCHES,
  // The CSS goes into the shadow root as text: no web-accessible file a site could use to detect the extension (10.1).
  cssInjectionMode: 'manual',
  async main(ctx) {
    const ui = await createShadowRootUi(ctx, {
      name: 'onigi-overlay',
      css,
      mode: 'closed',
      position: 'inline',
      anchor: '#movie_player',
      append: 'last',
      onMount(container, _shadow, host) {
        // Over the video, under YouTube's controls (z-index 59+).
        host.style.cssText = 'position:absolute;inset:0;z-index:41;pointer-events:none;';
        container.className = 'onigi-root';
        const root = createRoot(container);
        root.render(<Overlay />);
        return root;
      },
      onRemove: (root) => root?.unmount(),
    });
    ui.autoMount();
    startYouTube(ctx);
  },
});
