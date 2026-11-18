import { browser } from 'wxt/browser';

import { APPLE_MATCHES } from '../sites/applemusic/bridge';
import { NETFLIX_MATCHES } from '../sites/netflix/bridge';
import { YOUTUBE_MATCHES } from '../sites/youtube/bridge';
import { ANY_PAGE_ORIGINS, ANYPAGE_FILE, BOOTSTRAP_FILE, LOADED_FLAG, readInject } from './messages';

/**
 * "Any page" (docs/pc-reader.md 4.8, 10.1): an optional permission for every site, asked for when the learner turns it
 * on in Settings and removable there. While it is granted a tiny script (the bootstrap) is registered for
 * every page and frame; it does nothing until the first Shift, then asks the background to load the real script into
 * that frame. Driven by the permission's own events, so it holds however the permission was granted or taken away.
 */
const BOOTSTRAP_ID = 'onigi-reader-anypage';

/** The sites that already have their own overlay: two would fight over Shift. */
const EXCLUDED = [...YOUTUBE_MATCHES, ...NETFLIX_MATCHES, ...APPLE_MATCHES];

/** Registers the bootstrap while the permission is granted, and removes it when it is not. */
export async function syncAnyPage(): Promise<void> {
  const granted = await browser.permissions.contains({ origins: ANY_PAGE_ORIGINS });
  const registered = (await browser.scripting.getRegisteredContentScripts({ ids: [BOOTSTRAP_ID] })).length > 0;
  if (granted && !registered) {
    await browser.scripting.registerContentScripts([
      {
        id: BOOTSTRAP_ID,
        js: [BOOTSTRAP_FILE],
        matches: ANY_PAGE_ORIGINS,
        excludeMatches: EXCLUDED,
        allFrames: true,
        runAt: 'document_idle',
        persistAcrossSessions: true,
      },
    ]);
  } else if (!granted && registered) {
    await browser.scripting.unregisterContentScripts({ ids: [BOOTSTRAP_ID] });
  }
}

/** Starts keeping the registration right: now, and whenever the permission is added or removed. */
export function watchAnyPage(): void {
  const sync = () => void syncAnyPage().catch(() => undefined);
  sync();
  browser.permissions.onAdded.addListener(sync);
  browser.permissions.onRemoved.addListener(sync);
}

/**
 * Loads the any-page script into a frame. Asked by the bootstrap (its own tab and frame) or by one of our own pages (a tab
 * it names, the top frame). Answers whether it was loaded.
 */
export async function injectAnyPage(message: unknown, sender: { id?: string; tab?: { id?: number }; frameId?: number; url?: string }): Promise<boolean> {
  const request = readInject(message);
  if (!request || sender.id !== browser.runtime.id) return false;
  let tabId: number | undefined;
  let frameId = 0;
  if (sender.url?.startsWith(browser.runtime.getURL('/'))) {
    // One of our pages naming a tab.
    tabId = request.tabId;
  } else if (sender.tab) {
    // A page's bootstrap: its own frame.
    tabId = sender.tab.id;
    frameId = sender.frameId ?? 0;
  }
  if (tabId === undefined) return false;
  return injectInto(tabId, frameId);
}

/** Loads the script into one frame of a tab; false for a page Chrome does not let extensions read. */
export async function injectInto(tabId: number, frameId = 0): Promise<boolean> {
  try {
    const target = { tabId, frameIds: [frameId] };
    // Already there: a second copy would make WXT end the first one (a newer script of the same name replaces the old).
    const [there] = await browser.scripting.executeScript({ target, func: (flag: string) => (globalThis as Record<string, unknown>)[flag] === true, args: [LOADED_FLAG] });
    if (there?.result === true) return true;
    await browser.scripting.executeScript({ target, files: [ANYPAGE_FILE] });
    return true;
  } catch {
    // A page Chrome does not let extensions read (the Web Store, chrome://), or one that closed meanwhile.
    return false;
  }
}
