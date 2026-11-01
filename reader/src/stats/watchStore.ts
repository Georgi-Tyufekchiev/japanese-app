import { browser } from 'wxt/browser';

import { emptyWatchLog, validateWatchLog, type WatchLog } from './watchLog';

export const WATCH_KEY = 'watchLog';

/** The stored log; missing or damaged is an empty one. */
export async function loadWatchLog(): Promise<WatchLog> {
  const value = (await browser.storage.local.get(WATCH_KEY))[WATCH_KEY];
  if (value === undefined || value === null) return emptyWatchLog();
  try {
    return validateWatchLog(value);
  } catch {
    return emptyWatchLog();
  }
}

/** Reads, changes and stores the log (a read-modify-write: two tabs flushing at the same instant could lose a few seconds). */
export async function updateWatchLog(change: (log: WatchLog) => WatchLog): Promise<void> {
  const before = await loadWatchLog();
  const after = change(before);
  if (after !== before) await browser.storage.local.set({ [WATCH_KEY]: after });
}
