import { browser } from 'wxt/browser';

import { isAllowedSender } from '../../sites/lrclibBackground';
import { loadAiSettings } from '../background';
import { ollama } from '../ollama';
import { createSongJobs, type SongJobs, type SongRun } from './job';
import {
  readPortMessage,
  readSongRequest,
  SONG_PREP_CLEANUP_MESSAGE,
  SONG_PREP_EXPORT_MESSAGE,
  SONG_PREP_PORT,
  SONG_PREP_REMOVE_MESSAGE,
  SONG_PREP_STATUS_MESSAGE,
  type SongPrepWorkerMessage,
} from './messages';
import { createSongStore } from './store';

/**
 * The background script's side of preparing a song (docs/batch-c-song-translation.md C4). Listening is all it does by
 * itself: a run starts only from a `start` message on the port a page opened on the learner's click.
 */

let made: SongJobs | null = null;
/** The one instance, shared with the phone's songs (`phonePort.ts`). */
export const jobs = () =>
  (made ??= createSongJobs({
    store: createSongStore(),
    ollama,
    loadSettings: loadAiSettings,
    now: () => Date.now(),
    uuid: () => crypto.randomUUID(),
  }));

type Sender = { id?: string; url?: string; tab?: unknown };

/** Only our own content scripts, on the sites that play songs. */
const fromSongPage = (sender: Sender | undefined) => !!sender && sender.id === browser.runtime.id && !!sender.tab && isAllowedSender(sender.url);

export function watchSongPort(): void {
  browser.runtime.onConnect.addListener((port) => {
    // Other ports are the database's and the link's.
    if (port.name !== SONG_PREP_PORT) return;
    if (!fromSongPage(port.sender)) {
      port.disconnect();
      return;
    }
    let active: SongRun | null = null;
    let closed = false;
    const post = (message: SongPrepWorkerMessage) => {
      if (closed) return;
      try {
        port.postMessage(message);
      } catch {
        // The page is gone; its disconnect stops the run.
      }
    };
    port.onMessage.addListener((data: unknown) => {
      const message = readPortMessage(data);
      if (!message) return;
      if (message.type === 'ping') post({ type: 'pong' });
      else if (message.type === 'stop') active?.stop();
      else if (message.type === 'confirm') active?.confirm(message.token, message);
      else {
        // A second click while this tab's run goes on.
        if (active && !active.stopped) return;
        const run: SongRun | null = jobs().run(message, message.mode, {
          status: (status) => {
            if (active === run) post({ type: 'status', status });
          },
          confirm: (token) => post({ type: 'confirm', token }),
        });
        if (!run) {
          void jobs()
            .status(message)
            .then((status) => post({ type: 'end', status: { ...status, state: 'busy', reason: null } }));
          return;
        }
        active = run;
        void run.done.then((status) => {
          if (active !== run) return;
          active = null;
          post({ type: 'end', status });
        });
      }
    });
    port.onDisconnect.addListener(() => {
      closed = true;
      active?.stop();
    });
  });
}

/** The one-shot messages: storage only. Null when the message isn't one of them. */
export function answerSongMessage(message: unknown, sender: Sender): Promise<unknown> | null {
  const type = (message as { type?: unknown } | null)?.type;
  const known = [SONG_PREP_STATUS_MESSAGE, SONG_PREP_REMOVE_MESSAGE, SONG_PREP_CLEANUP_MESSAGE, SONG_PREP_EXPORT_MESSAGE] as const;
  if (!known.some((k) => k === type)) return null;
  if (!fromSongPage(sender)) return Promise.resolve(null);
  if (type === SONG_PREP_CLEANUP_MESSAGE) return jobs().cleanup();
  const request = readSongRequest(message);
  if (!request) return Promise.resolve(null);
  if (type === SONG_PREP_EXPORT_MESSAGE) return jobs().exportFile(request);
  return type === SONG_PREP_STATUS_MESSAGE ? jobs().status(request) : jobs().remove(request);
}
