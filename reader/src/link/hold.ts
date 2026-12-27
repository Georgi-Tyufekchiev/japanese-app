import { browser } from 'wxt/browser';

/**
 * Onigi Reader's holdSync (services/sync.ts on the phone): while a Study review session is open, an incoming link
 * sync waits, so the data under the session (and its Undo) isn't replaced halfway. A session holds a port open to
 * the offscreen document; a closed tab or a crash closes the port too, so a hold can't be left behind.
 */

const HOLD_PORT = 'onigi-reader:link-hold';

/** In a review session (Study): call when it opens; call the returned function when it closes. */
export function holdLinkSync(): () => void {
  const port = browser.runtime.connect({ name: HOLD_PORT });
  return () => port.disconnect();
}

let holds = 0;
/** How many sessions have ever opened here. */
let opened = 0;
let released: (() => void)[] = [];

/** In the offscreen document: counts the open holds. */
export function countLinkHolds(): void {
  browser.runtime.onConnect.addListener((port) => {
    if (port.name !== HOLD_PORT) return;
    holds += 1;
    opened += 1;
    port.onDisconnect.addListener(() => {
      holds -= 1;
      if (holds > 0) return;
      for (const resolve of released) resolve();
      released = [];
    });
  });
}

/** Resolves once no review session is open (at once if none is). */
export function whenNoSession(): Promise<void> {
  return holds === 0 ? Promise.resolve() : new Promise((resolve) => released.push(resolve));
}

/**
 * This PC's data for a sync, read while no review session is open: sent from under one, a review it then undoes would
 * come back with the merge. Read again if a session opened meanwhile. `waiting` is called when it has to wait, so the
 * wait shows.
 */
export async function betweenSessions<T>(read: () => Promise<T>, waiting?: () => void): Promise<T> {
  for (;;) {
    if (holds > 0) waiting?.();
    await whenNoSession();
    const before = opened;
    const value = await read();
    if (holds === 0 && opened === before) return value;
  }
}
