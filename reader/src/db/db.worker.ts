/// <reference lib="webworker" />
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';

import { prepareConnection } from './open';
import type { ToWorker, WorkerStatus } from './protocol';
import { createSqlServer } from './server';

/**
 * The database worker (docs/pc-reader.md 6.2): owns SQLite, with user.db in the Origin Private File System
 * (opfs-sahpool, one connection) and the dictionary in memory. Started by the offscreen document, which passes on
 * the requests of every client (Study's tabs, the offscreen document's own api calls) tagged with who sent them,
 * so the server can apply each client's rights and the cross-client transaction lock (6.3, 10.3).
 */
declare const self: DedicatedWorkerGlobalScope;

/** opfs-sahpool keeps its files under this OPFS directory; the name is permanent (a new one orphans the data). */
const POOL = 'onigi-reader';
const USER_DB = '/user.db';

const post = (status: WorkerStatus) => self.postMessage(status);

// One owner per profile: should a second worker ever start, it is told the database is busy instead of failing
// inside OPFS. The lock is held for the worker's whole life.
void navigator.locks.request('onigi-reader-db', { ifAvailable: true }, async (lock) => {
  if (!lock) {
    post({ kind: 'busy' });
    return;
  }
  try {
    const [sqlite3, dictionary, morphology, names] = await Promise.all([
      sqlite3InitModule(),
      fetchDictionary(),
      fetchOptionalDatabase('/morph.db'),
      fetchOptionalDatabase('/names.db'),
    ]);
    const pool = await sqlite3.installOpfsSAHPoolVfs({ name: POOL });
    const user = new pool.OpfsSAHPoolDb(USER_DB);
    const server = createSqlServer(await prepareConnection(sqlite3, user, dictionary, morphology, names));
    self.onmessage = (event: MessageEvent<ToWorker>) => {
      const message = event.data;
      if (message.kind === 'connect') server.connect(message.client, message.rights);
      else if (message.kind === 'disconnect') server.disconnect(message.client);
      else
        void server
          .handle(message.client, message.request)
          .then((response) => self.postMessage({ client: message.client, response }));
    };
    post({ kind: 'ready' });
  } catch (error) {
    post({ kind: 'failed', message: error instanceof Error ? error.message : String(error) });
    return;
  }
  await new Promise<never>(() => undefined);
});

/** dict.db from the extension package (copied into reader/public at build time). */
async function fetchDictionary(): Promise<Uint8Array> {
  const response = await fetch('/dict.db');
  if (!response.ok) throw new Error('dict.db is missing from the extension: run `npm run copy:dict` in reader/.');
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * An optional database from the package, or null: morph.db (the morphological dictionary, scripts/parser/build-morph-db.js)
 * and names.db (people's names, scripts/etl/build-names-db.js) are built locally. A missing file may come back as a
 * page, so the SQLite header decides.
 */
async function fetchOptionalDatabase(url: string): Promise<Uint8Array | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    return new TextDecoder().decode(bytes.subarray(0, 15)) === 'SQLite format 3' ? bytes : null;
  } catch {
    return null;
  }
}
