import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';

/** The toolbar button opens Study, or brings its tab to the front: one Study tab owns the database. */
export default defineBackground(() => {
  browser.action.onClicked.addListener(() => void openStudy());
  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') void openStudy();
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
