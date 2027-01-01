import { browser } from 'wxt/browser';

import { songKey } from '@/utils/songHints';
import { rawSongLines } from '@/utils/songLines';
import { lrclibIdOf, readFromPhone, type SongAsk, type SongReason } from '@/utils/songWire';

import { SONG_PHONE_KEY, SONG_PHONE_STOP_MESSAGE } from '../../link/phoneSong';
import { lyricsById } from '../../sites/lrclibBackground';
import { loadAiSettings } from '../background';
import { jobs } from './background';
import type { SongRun } from './job';
import { readSongRequest, type SongPrepStatus, type SongRequest } from './messages';
import { SONG_PHONE_PORT, type PhoneRunMessage, type PhoneRunReply, type PhoneRunResult } from './phoneMessages';

/**
 * The background script's side of a song the phone asked for (docs/songs.md 18). The learner's tap on the phone is the
 * click: a run starts only from a `start` message on the port the offscreen document's queue opened for it.
 */

interface Session {
  /** The learner's Stop on the PC. */
  stopped: boolean;
  /** Its port closed: nothing more is heard or written. */
  gone: boolean;
  run: SongRun | null;
}

/** The one Stop ends. */
let current: Session | null = null;

const failed = (reason: SongReason): PhoneRunResult => ({ kind: 'failed', reason });
const blocked = (reason: SongReason | 'queued'): PhoneRunResult => ({ kind: 'blocked', reason });

/** For Study's line, since a run takes the learner's memory. */
const track = (value: { done: number; total: number } | null) =>
  void (value ? browser.storage.local.set({ [SONG_PHONE_KEY]: value }) : browser.storage.local.remove(SONG_PHONE_KEY)).catch(() => undefined);

/** The rows of the lyrics the phone has, fetched by their number; only if their key is the phone's. */
async function requestFor(ask: SongAsk): Promise<SongRequest | PhoneRunResult> {
  const found = await lyricsById(lrclibIdOf(ask.source));
  if (typeof found === 'string') return found === 'offline' ? blocked('offline') : failed('lyrics');
  for (const lyrics of [found.synced, found.plain]) {
    if (!lyrics) continue;
    const { texts } = rawSongLines(lyrics);
    if (songKey(ask.source, texts) !== ask.song) continue;
    const rows = texts.map((text) => ({ text, english: null, alignment: 'own' as const }));
    return readSongRequest({ source: ask.source, rows }) ?? failed('failed');
  }
  return failed('lyrics');
}

async function exported(request: SongRequest): Promise<PhoneRunResult> {
  const text = await jobs().exportFile(request);
  return text === null ? failed('failed') : { kind: 'file', text };
}

/** How the run ended, in the phone's words. `again`: the world moved under it. */
function resultOf(status: SongPrepStatus, request: SongRequest): PhoneRunResult | Promise<PhoneRunResult> | 'again' {
  const { state, reason } = status;
  if (state === 'ready' || state === 'partial') return status.rows.length ? exported(request) : failed('no-english');
  if (state === 'covered') return failed('no-english');
  if (state === 'off' || reason === 'off') return blocked('off');
  if (state === 'stale') return 'again';
  if (state === 'cancelled') return failed(reason === null ? 'stopped' : 'failed');
  if (reason === 'unreachable' || reason === 'timeout') return blocked('ollama');
  if (reason === 'refused') return blocked('setup');
  if (reason === 'no-model' || reason === 'no-profile') return blocked('model');
  if (reason === 'no-english') return failed('no-english');
  return failed(reason === 'storage' || reason === 'storage-full' ? 'storage' : 'failed');
}

async function translate(ask: SongAsk, session: Session, post: (message: PhoneRunReply) => void): Promise<PhoneRunResult> {
  if (!(await loadAiSettings()).enabled) return blocked('off');
  const request = await requestFor(ask);
  if ('kind' in request) return request;
  for (let attempt = 0; ; attempt++) {
    const before = await jobs().status(request);
    if (session.stopped) return failed('stopped');
    // Nobody is listening any more: the model is not loaded for no one.
    if (session.gone) return failed('failed');
    // Already made, or judged line by line with nothing left to try: Ollama is never asked.
    const settled = before.state === 'partial' && before.rows.length > 0 && before.failed === 0 && before.done + before.unresolved === before.missing;
    if (before.state === 'ready' || settled) return exported(request);
    const report = (status: SongPrepStatus) => {
      if (session.gone) return;
      const progress = { done: status.done + status.failed + status.unresolved, total: status.missing };
      track(progress);
      post({ type: 'progress', ...progress });
    };
    const run: SongRun | null = jobs().run(request, before.failed > 0 ? 'retry' : 'resume', {
      status: report,
      confirm: (token) => run?.confirm(token, request),
    });
    if (!run) return blocked('queued');
    session.run = run;
    track({ done: 0, total: before.missing });
    const status = await run.done;
    // A Stop that came after the last line changes nothing.
    const result = session.stopped && status.state !== 'ready' && status.state !== 'partial' ? failed('stopped') : resultOf(status, request);
    if (result !== 'again') return result;
    if (attempt > 0) return failed('failed');
  }
}

/** The offscreen document: our own page with no tab. */
const fromOffscreen = (sender: { id?: string; url?: string; tab?: unknown } | undefined) =>
  !!sender && sender.id === browser.runtime.id && !sender.tab && !!sender.url?.endsWith('/offscreen.html');

export function watchPhoneSongPort(): void {
  // A script killed mid-run left its line behind.
  track(null);
  browser.runtime.onConnect.addListener((port) => {
    if (port.name !== SONG_PHONE_PORT) return;
    if (!fromOffscreen(port.sender)) {
      port.disconnect();
      return;
    }
    const session: Session = { stopped: false, gone: false, run: null };
    let started = false;
    const post = (message: PhoneRunReply) => {
      if (session.gone) return;
      try {
        port.postMessage(message);
      } catch {
        // Gone: its disconnect stops the run.
      }
    };
    const leave = () => {
      if (current !== session) return;
      current = null;
      track(null);
    };
    port.onMessage.addListener((data: unknown) => {
      const message = data as PhoneRunMessage | null;
      if (message?.type === 'ping') return post({ type: 'pong' });
      if (message?.type === 'stop') {
        session.gone = true;
        session.run?.stop();
        return leave();
      }
      if (message?.type !== 'start' || started) return;
      const ask = readFromPhone({ op: 'want', songs: [message] })?.songs[0];
      if (!ask) return;
      started = true;
      current = session;
      void translate(ask, session, post)
        .catch(() => failed('failed'))
        .then((result) => {
          leave();
          post({ type: 'end', result });
        });
    });
    port.onDisconnect.addListener(() => {
      session.gone = true;
      session.run?.stop();
      leave();
    });
  });
}

/** The learner's Stop in Study. Null when the message isn't that one. */
export function answerPhoneSongStop(message: unknown, sender: { id?: string; url?: string }): Promise<boolean> | null {
  if ((message as { type?: unknown } | null)?.type !== SONG_PHONE_STOP_MESSAGE) return null;
  if (sender.id !== browser.runtime.id || !sender.url?.startsWith(browser.runtime.getURL('/study.html'))) return Promise.resolve(false);
  if (current) {
    current.stopped = true;
    current.run?.stop();
  } else {
    // Nothing runs: a line left over goes.
    track(null);
  }
  return Promise.resolve(true);
}
