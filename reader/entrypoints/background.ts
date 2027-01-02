import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';

import { cancelAi, readSentence, testOllama, translateLine, writeExample } from '../src/ai/background';
import { answerSongMessage, watchSongPort } from '../src/ai/song/background';
import { answerPhoneSongStop, watchPhoneSongPort } from '../src/ai/song/phonePort';
import { AI_EXAMPLE_MESSAGE, AI_READS_MESSAGE, readExampleRequest, readReadsRequest } from '../src/ai/tasks';
import { AI_CANCEL_MESSAGE, AI_TEST_MESSAGE, AI_TRANSLATE_MESSAGE, readAiRequest } from '../src/ai/translate';
import { INJECT_MESSAGE } from '../src/anypage/messages';
import { UNDERLINE_COMMAND, underlineActiveTab } from '../src/anypage/command';
import { injectAnyPage, watchAnyPage } from '../src/anypage/registration';
import { CLOSE_DB, ENSURE_DB } from '../src/db/client';
import { answerLinkRequest, forwardLinkChanges, probeLink } from '../src/link/loop';
import { LRCLIB_MESSAGE, readRequest } from '../src/sites/lrclib';
import { findLyrics, isAllowedSender } from '../src/sites/lrclibBackground';
import { isSiteUrl } from '../src/sites/registry';

/**
 * The toolbar button opens Study, or brings its tab to the front. Any client (Study, the overlay on a video site)
 * asks here for the offscreen document that owns the database before connecting to it (docs/pc-reader.md 6.1).
 */
export default defineBackground(() => {
  // The link with KanjiApp (pc-reader.md 5.4): while no offscreen document runs, look for the phone once a minute.
  // Created once: creating it again on every service worker start would restart its minute.
  void browser.alarms.get(LINK_ALARM).then((alarm) => {
    if (!alarm) void browser.alarms.create(LINK_ALARM, { periodInMinutes: 1 });
  });
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === LINK_ALARM) void startLinkIfPhoneAnswers().catch(() => undefined);
  });
  forwardLinkChanges();
  // Preparing a song (docs/batch-c-song-translation.md): only listens; a run starts from the learner's click.
  watchSongPort();
  // A song asked for on the phone (docs/songs.md 18): only listens; the offscreen document's queue starts a run.
  watchPhoneSongPort();
  // "Any page" (pc-reader.md 4.8): its bootstrap script is registered while the optional permission is granted.
  watchAnyPage();
  // The toolbar button opens Study, or brings its tab to the front (no popup menu: everything is in Study).
  browser.action.onClicked.addListener(() => void openStudy());
  browser.commands.onCommand.addListener((command, tab) => {
    if (command === UNDERLINE_COMMAND) void underlineActiveTab(tab).catch(() => undefined);
  });
  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') void openStudy();
  });
  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    const type = (message as { type?: unknown } | null)?.type;
    // Loads the any-page script into a tab: from a page's bootstrap.
    if (type === INJECT_MESSAGE) return injectAnyPage(message, sender);
    // The offscreen document's link reads its settings and reports its status here (it has no chrome.storage).
    const link = answerLinkRequest(message, sender);
    if (link) return link;
    const song = answerSongMessage(message, sender);
    if (song) return song;
    const stop = answerPhoneSongStop(message, sender);
    if (stop) return stop;
    // The local AI (pc-reader.md 10.6): our own pages, and our content scripts on the sites we run on.
    if (type === AI_TRANSLATE_MESSAGE || type === AI_CANCEL_MESSAGE || type === AI_TEST_MESSAGE) {
      const ownPage = sender.id === browser.runtime.id && !!sender.url?.startsWith(browser.runtime.getURL('/'));
      if (sender.id !== browser.runtime.id || !(ownPage || (sender.tab && isSiteUrl(sender.url)))) return Promise.resolve(null);
      if (type === AI_CANCEL_MESSAGE) {
        const { text, context } = message as { text?: unknown; context?: unknown };
        if (typeof text === 'string' && text.trim()) cancelAi(text, context);
        return Promise.resolve(true);
      }
      if (type === AI_TEST_MESSAGE) return ownPage ? testOllama() : Promise.resolve(null);
      const request = readAiRequest(message);
      return request ? translateLine(request) : Promise.resolve(null);
    }
    // Written examples and "reads as" (R8): the Study page only, since they take text the page chose.
    if (type === AI_EXAMPLE_MESSAGE || type === AI_READS_MESSAGE) {
      const ownPage = sender.id === browser.runtime.id && !!sender.url?.startsWith(browser.runtime.getURL('/'));
      if (!ownPage) return Promise.resolve(null);
      if (type === AI_EXAMPLE_MESSAGE) {
        const request = readExampleRequest(message);
        return request ? writeExample(request) : Promise.resolve(null);
      }
      const request = readReadsRequest(message);
      return request ? readSentence(request) : Promise.resolve(null);
    }
    if (type === LRCLIB_MESSAGE) {
      const request = readRequest(message);
      // Only our own content scripts, on the sites that play songs.
      if (!request || sender.id !== browser.runtime.id || !sender.tab || !isAllowedSender(sender.url)) return Promise.resolve(null);
      return findLyrics(request).catch(() => null);
    }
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

const LINK_ALARM = 'kanjiapp-link';

/** The offscreen document runs the link itself; without one, a phone that answers starts it. */
async function startLinkIfPhoneAnswers(): Promise<void> {
  const existing = await browser.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (existing.length === 0 && (await probeLink())) await ensureOffscreen();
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
