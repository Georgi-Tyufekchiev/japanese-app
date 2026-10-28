import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';

import { CLOSE_DB, ENSURE_DB } from '../src/db/client';

/**
 * The toolbar button opens Study, or brings its tab to the front. Any client (Study, the overlay on a video site)
 * asks here for the offscreen document that owns the database before connecting to it (docs/pc-reader.md 6.1).
 */
export default defineBackground(() => {
  browser.action.onClicked.addListener(() => void openStudy());
  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') void openStudy();
  });
  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    const type = (message as { type?: unknown } | null)?.type;
    // Only the offscreen document itself (an extension page with no tab) may ask to be closed.
    if (type === CLOSE_DB && sender.id === browser.runtime.id && !sender.tab && sender.url?.endsWith('/offscreen.html'))
      return browser.offscreen.closeDocument().then(
        () => true,
        () => false,
      );
    if (type !== ENSURE_DB) return undefined;
    return ensureOffscreen().then(() => true);
  });
});

async function openStudy(): Promise<void> {
  const url = browser.runtime.getURL('/study.html');
  // getContexts needs no `tabs` permission (pc-reader.md 10.1) and sees only the extension's own pages.
  const tabs = await browser.runtime.getContexts({ contextTypes: ['TAB'] });
  const study = tabs.find((context) => context.documentUrl?.startsWith(url));
  if (study && study.tabId >= 0) {
    await browser.tabs.update(study.tabId, { active: true });
    if (study.windowId >= 0) await browser.windows.update(study.windowId, { focused: true });
    return;
  }
  await browser.tabs.create({ url });
}

let creating: Promise<void> | null = null;

/** One offscreen document at a time: Chrome refuses a second, so concurrent requests share one creation. */
async function ensureOffscreen(): Promise<void> {
  const existing = await browser.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (existing.length > 0) return;
  creating ??= browser.offscreen
    .createDocument({
      url: browser.runtime.getURL('/offscreen.html'),
      reasons: ['WORKERS'],
      justification: 'Runs the SQLite database worker that Study and the subtitle overlay share.',
    })
    .finally(() => {
      creating = null;
    });
  await creating;
}
