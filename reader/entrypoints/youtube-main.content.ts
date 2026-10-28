import { defineContentScript } from 'wxt/utils/define-content-script';

import { YOUTUBE_MATCHES } from '../src/sites/youtube/bridge';
import { startPageSide } from '../src/sites/youtube/pageSide';

/** The YouTube adapter's page half, in the page's own JavaScript before the player starts (docs/pc-reader.md 6.6). */
export default defineContentScript({
  matches: YOUTUBE_MATCHES,
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    startPageSide();
  },
});
