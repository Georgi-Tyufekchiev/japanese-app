import { browser } from 'wxt/browser';

import { useOverlay } from './store';

/** The English line on or off, for this PC (E, or the 鬼 menu). */
const KEY = 'onigi-reader:english';

export async function loadEnglish(): Promise<void> {
  try {
    if ((await browser.storage.local.get(KEY))[KEY] === true) useOverlay.setState({ englishShown: true });
  } catch {
    // Storage unavailable: off, the default.
  }
}

export function toggleEnglish(): void {
  const shown = !useOverlay.getState().englishShown;
  useOverlay.setState({ englishShown: shown });
  void browser.storage.local.set({ [KEY]: shown }).catch(() => undefined);
}
