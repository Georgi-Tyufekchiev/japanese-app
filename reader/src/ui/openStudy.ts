import { browser } from 'wxt/browser';

/**
 * Brings Study's tab to the front, or opens it: Study runs in one tab only (db.worker.ts), so a second one is never
 * made. The toolbar button, and the Study link of the text reader and the local video page.
 */
export async function openStudy(): Promise<void> {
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
