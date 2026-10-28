import { browser } from 'wxt/browser';

import { useOverlay } from './store';

/**
 * The overlay on or off, for this PC (the badge's Off, Alt+O). Off, it shows nothing and turns nothing on: YouTube's
 * captions go back to what they were. Kept in the extension's local storage; read before anything is turned on.
 */
const KEY = 'onigi-reader:enabled';

export async function loadEnabled(): Promise<void> {
  let enabled = true;
  try {
    enabled = (await browser.storage.local.get(KEY))[KEY] !== false;
  } catch {
    // Storage unavailable: on, as before.
  }
  useOverlay.setState({ enabled });
}

export function setEnabled(enabled: boolean): void {
  useOverlay.setState({ enabled });
  void browser.storage.local.set({ [KEY]: enabled }).catch(() => undefined);
}
