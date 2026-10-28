/// <reference lib="webworker" />
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';

import { prepareConnection } from './open';
import type { WorkerStatus } from './protocol';
import { createSqlServer } from './server';

/**
 * The database worker (docs/pc-reader.md 6.2): owns SQLite, with user.db in the Origin Private File System
 * (opfs-sahpool, one connection) and the dictionary in memory. Started by Study's page for now; later by the
 * offscreen document, so the overlay can use it while no Study tab is open (6.1).
 */
declare const self: DedicatedWorkerGlobalScope;

/** opfs-sahpool keeps its files under this OPFS directory; the name is permanent (a new one orphans the data). */
const POOL = 'onigi-reader';
const USER_DB = '/user.db';
/** The page that started this worker: one client, allowed `sql` (an extension page, 10.3). */
const PAGE = 'page';

const post = (status: WorkerStatus) => self.postMessage(status);

// One owner per profile: a second Study tab waits for nothing and is told the database is busy, instead of
// failing inside OPFS. The lock is held for the worker's whole life.
void navigator.locks.request('onigi-reader-db', { ifAvailable: true }, async (lock) => {
  if (!lock) {
    post({ kind: 'busy' });
    return;
  }
  try {
    const [sqlite3, dictionary] = await Promise.all([sqlite3InitModule(), fetchDictionary()]);
    const pool = await sqlite3.installOpfsSAHPoolVfs({ name: POOL });
    const user = new pool.OpfsSAHPoolDb(USER_DB);
    const server = createSqlServer(await prepareConnection(sqlite3, user, dictionary));
    server.connect(PAGE, { sql: true });
    self.onmessage = (event: MessageEvent) => {
      void server.handle(PAGE, event.data).then((response) => self.postMessage(response));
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
