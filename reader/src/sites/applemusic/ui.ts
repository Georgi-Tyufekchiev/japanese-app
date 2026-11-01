import { browser } from 'wxt/browser';
import { create } from 'zustand';

import type { AppleStatus } from './controller';

/** Open or closed, for this PC (the × on the panel, the tab that brings it back). Open until the learner closes it. */
const KEY = 'onigi-reader:songs-panel';

interface AppleUi {
  open: boolean;
  status: AppleStatus;
}

export const useAppleUi = create<AppleUi>(() => ({ open: true, status: { kind: 'idle' } }));

export async function loadSongsPanel(): Promise<void> {
  try {
    if ((await browser.storage.local.get(KEY))[KEY] === false) useAppleUi.setState({ open: false });
  } catch {
    // Storage unavailable: open, the default.
  }
}

export function setSongsPanel(open: boolean): void {
  useAppleUi.setState({ open });
  void browser.storage.local.set({ [KEY]: open }).catch(() => undefined);
}
