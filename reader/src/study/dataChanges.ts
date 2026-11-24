import { browser } from 'wxt/browser';

import { isDataChanged } from '../db/protocol';
import { useDataStore } from './dataStore';

/** Several writes in a row (words marked known while a video plays) load the open page once. */
export const SETTLE_MS = 1000;

/**
 * What Study does with "the data changed elsewhere" (a link sync, the overlay): a page on screen loads again once the
 * writes settle; a hidden tab only notes it, and loads when it is shown again, so a video watched in another tab
 * never makes the hidden Study page read everything after each word.
 */
export function dataChangeWatcher(deps: { visible: () => boolean; changed: () => void; settleMs?: number }) {
  let pending = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    changedElsewhere(): void {
      if (!deps.visible()) {
        pending = true;
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(deps.changed, deps.settleMs ?? SETTLE_MS);
    },
    shown(): void {
      if (!pending) return;
      pending = false;
      clearTimeout(timer);
      deps.changed();
    },
  };
}

/** Study listens for the offscreen document's DATA_CHANGED_MESSAGE while it is open; returns the cleanup. */
export function watchDataChanges(): () => void {
  const watcher = dataChangeWatcher({
    visible: () => document.visibilityState === 'visible',
    changed: () => useDataStore.getState().changed(),
  });
  const onMessage = (message: unknown, sender: { id?: string; tab?: unknown; url?: string }) => {
    if (isDataChanged(message, sender, browser.runtime.id)) watcher.changedElsewhere();
    return undefined;
  };
  const onVisibility = () => {
    if (document.visibilityState === 'visible') watcher.shown();
  };
  browser.runtime.onMessage.addListener(onMessage);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    browser.runtime.onMessage.removeListener(onMessage);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
