import { defineContentScript } from 'wxt/utils/define-content-script';

import { APPLE_MATCHES } from '../src/sites/applemusic/bridge';
import { startPageSide } from '../src/sites/applemusic/pageSide';

/** The Apple Music adapter's page half, in the page's own JavaScript before the player starts (docs/pc-reader.md 6.6). */
export default defineContentScript({
  matches: APPLE_MATCHES,
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    startPageSide();
  },
});
