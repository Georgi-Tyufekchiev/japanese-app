import { browser } from 'wxt/browser';
import { create } from 'zustand';

import type { SongStatus } from './status';

/** Open or closed, for this PC (the × on the panel, the tab that brings it back). Open until the learner closes it. */
const KEY = 'onigi-reader:songs-panel';

interface SongsUi {
  open: boolean;
  /** Full-screen lyrics over the video (YouTube) while the video is full screen; L turns them off and on. */
  fullShown: boolean;
  status: SongStatus;
}

export const useSongsUi = create<SongsUi>(() => ({ open: true, fullShown: true, status: { kind: 'idle' } }));

export async function loadSongsPanel(): Promise<void> {
  try {
    if ((await browser.storage.local.get(KEY))[KEY] === false) useSongsUi.setState({ open: false });
  } catch {
    // Storage unavailable: open, the default.
  }
}

export function setSongsPanel(open: boolean): void {
  useSongsUi.setState({ open });
  void browser.storage.local.set({ [KEY]: open }).catch(() => undefined);
}
