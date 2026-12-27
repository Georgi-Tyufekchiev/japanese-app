import { browser } from 'wxt/browser';

import bundledDictionaryVersion from '@/assets/dict-version.json';
import { createUserDataSnapshot } from '@/services/db/backup';
import { setDefaultAnalysis } from '@/services/db/breakdown';
import { setDatabase } from '@/services/db/connection';
import { loadStructure, prepareMorphAnalysis } from '@/services/db/morph';
import { mergeAndApply } from '@/services/db/syncApply';
import { localCompat } from '@/services/db/syncCompat';

import { SONG_PHONE_PORT } from '../../src/ai/song/phoneMessages';
import { createPhoneQueue } from '../../src/ai/song/phoneQueue';
import { saveSafetyCopy } from '../../src/data/safetyCopies';
import { runApi } from '../../src/db/api';
import { CLOSE_DB, proxyDatabase } from '../../src/db/client';
import {
  changesData,
  checkApiRequest,
  DATA_CHANGED_MESSAGE,
  DB_PORT,
  type FromWorker,
  type PortMessage,
  type Response,
  type ToWorker,
  type WorkerStatus,
} from '../../src/db/protocol';
import { betweenSessions, countLinkHolds } from '../../src/link/hold';
import { linkBusy, linkWaiting, startLinkLoop } from '../../src/link/loop';

/**
 * The offscreen document (docs/pc-reader.md 6.1): starts the database worker and is the one place every client
 * reaches it. Extension pages (Study) get the `sql` level, passed on to the worker tagged with their port; content
 * scripts get only the `api` level, run here over the shared services (10.3). It works without a Study tab open, and
 * closes itself after `IDLE_MS` with no Study tab and no request (6.1): the dictionary (~100 MB in memory) isn't
 * kept for a video tab left open; the next subtitle track starts it again. A link with KanjiApp counts as activity.
 */
const worker = new Worker(new URL('../../src/db/db.worker.ts', import.meta.url), { type: 'module' });
const toWorker = (message: ToWorker) => worker.postMessage(message);

/** Answers from the worker, by client: a port, or this document's own services. */
const listeners = new Map<string, (response: Response) => void>();
const SELF = 'offscreen';

/** Songs the phone asked for; each one runs in the background script, over its own port. */
const songs = createPhoneQueue({ connect: () => browser.runtime.connect({ name: SONG_PHONE_PORT }) });

/** The learner's data changed outside Study (a link sync, the overlay): open Study pages load again. */
const announceDataChanged = () => void browser.runtime.sendMessage({ type: DATA_CHANGED_MESSAGE }).catch(() => undefined);

const ready = new Promise<WorkerStatus>((resolve) => {
  worker.onerror = (event) => resolve({ kind: 'failed', message: event.message || 'The database worker failed.' });
  worker.onmessage = (event: MessageEvent<FromWorker>) => {
    const message = event.data;
    if ('kind' in message) return resolve(message);
    listeners.get(message.client)?.(message.response);
  };
});

// This document's own connection: the api calls run the shared services over it.
void ready.then((status) => {
  if (status.kind !== 'ready') return;
  toWorker({ kind: 'connect', client: SELF, rights: { sql: true } });
  const { database } = proxyDatabase(
    (request) => toWorker({ kind: 'request', client: SELF, request }),
    (onResponse) => listeners.set(SELF, onResponse),
  );
  setDatabase(database);
  setDefaultAnalysis(
    (texts) => prepareMorphAnalysis(database, texts),
    () => loadStructure(database),
  );
  countLinkHolds();
  // The home Wi-Fi link with KanjiApp (pc-reader.md 5.4): tries every 15 s while this document runs.
  startLinkLoop({
    compat: localCompat(bundledDictionaryVersion.version),
    // Neither sent nor applied under an open Study review session (its Undo points at rows a sync replaces, and a review
    // it takes back would return): wait for it to end.
    snapshot: () => betweenSessions(createUserDataSnapshot, linkWaiting),
    apply: (remote) =>
      betweenSessions(async () => undefined, linkWaiting).then(() => mergeAndApply(remote, { beforeApply: () => saveSafetyCopy('sync') })),
    applied: announceDataChanged,
    songs,
  });
});

const extensionOrigin = new URL(browser.runtime.getURL('/')).origin;
let nextClient = 0;

const IDLE_MS = 10 * 60_000;
const IDLE_CHECK_MS = 60_000;
/** Study pages connected (they keep it open), and when anything last asked for something. */
let pages = 0;
let lastActivity = Date.now();
setInterval(() => {
  if (linkBusy() || songs.busy()) lastActivity = Date.now();
  if (pages === 0 && Date.now() - lastActivity >= IDLE_MS) void browser.runtime.sendMessage({ type: CLOSE_DB }).catch(() => undefined);
}, IDLE_CHECK_MS);

browser.runtime.onConnect.addListener((port) => {
  if (port.name !== DB_PORT) return;
  // An extension page of our own (Study, later the side panel) may use SQL; a content script runs inside a website.
  const page = port.sender?.url ? new URL(port.sender.url).origin === extensionOrigin : false;
  const client = `${page ? 'page' : 'content'}-${++nextClient}`;
  lastActivity = Date.now();
  if (page) pages += 1;
  const send = (message: PortMessage) => {
    try {
      port.postMessage(message);
    } catch {
      // The port closed meanwhile.
    }
  };
  let open = true;
  port.onDisconnect.addListener(() => {
    open = false;
    if (page) pages -= 1;
    lastActivity = Date.now();
    listeners.delete(client);
    toWorker({ kind: 'disconnect', client });
  });

  void ready.then((status) => {
    if (!open) return;
    send({ kind: 'status', status });
    if (status.kind !== 'ready') return;
    listeners.set(client, send);
    toWorker({ kind: 'connect', client, rights: { sql: page } });
    port.onMessage.addListener((message: unknown) => {
      lastActivity = Date.now();
      const kind = (message as { kind?: unknown } | null)?.kind;
      if (kind === 'sql') return toWorker({ kind: 'request', client, request: message });
      const id = typeof (message as { id?: unknown })?.id === 'number' ? (message as { id: number }).id : -1;
      try {
        const request = checkApiRequest(message);
        runApi(request).then(
          (value) => {
            send({ id, ok: true, value });
            if (changesData(request.call)) announceDataChanged();
          },
          (error: unknown) => send({ id, ok: false, error: error instanceof Error ? error.message : String(error) }),
        );
      } catch (error) {
        send({ id, ok: false, error: error instanceof Error ? error.message : String(error) });
      }
    });
  });
});
