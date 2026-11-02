import { defineContentScript } from 'wxt/utils/define-content-script';

import { NETFLIX_MATCHES } from '../src/sites/netflix/bridge';
import { startPageSide } from '../src/sites/netflix/pageSide';

/** The Netflix adapter's page half, in the page's own JavaScript, where the player can be seen (docs/pc-reader.md 4.1.1). */
export default defineContentScript({
  matches: NETFLIX_MATCHES,
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    startPageSide();
  },
});
