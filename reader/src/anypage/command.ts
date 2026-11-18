import { browser } from 'wxt/browser';

import { NO_STATUS, PAGE_MESSAGE, type PageCommand, type PageStatus } from './messages';
import { injectInto } from './registration';

/** The manifest's command name for "Underline this page" (docs/pc-sources.md V6). */
export const UNDERLINE_COMMAND = 'underline-page';
/** Suggested key; the learner can change it in the browser's extension shortcut settings. */
export const UNDERLINE_SHORTCUT = 'Alt+Shift+U';

const send = (tabId: number, command: PageCommand): Promise<PageStatus> =>
  browser.tabs.sendMessage(tabId, { type: PAGE_MESSAGE, command }, { frameId: 0 }) as Promise<PageStatus>;

/** Asks the page's script, loading it first when it is not there yet; null when the page cannot be read. */
async function ask(tabId: number, command: PageCommand): Promise<PageStatus | null> {
  try {
    return await send(tabId, command);
  } catch {
    if (command === 'status' || command === 'clear') return NO_STATUS;
  }
  if (!(await injectInto(tabId))) return null;
  try {
    return await send(tabId, command);
  } catch {
    return null;
  }
}

/**
 * The shortcut: underline the page you are on, or take the underlines off when they are there. A command grants
 * activeTab for that tab; a page that cannot be read (chrome://, the store, our own pages) is left alone, quietly.
 */
export async function underlineActiveTab(tab?: { id?: number }): Promise<void> {
  const id = tab?.id ?? (await browser.tabs.query({ active: true, currentWindow: true }))[0]?.id;
  if (id === undefined) return;
  const status = await ask(id, 'status');
  await ask(id, status?.state === 'done' ? 'clear' : 'underline');
}
