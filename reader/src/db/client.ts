import { browser } from 'wxt/browser';

import { setDefaultAnalysis } from '@/services/db/breakdown';
import { setDatabase } from '@/services/db/connection';
import { loadStructure, prepareMorphAnalysis } from '@/services/db/morph';
import type { Database } from '@/services/db/dbTypes';

import { normalizeParams } from './engine';
import { DB_PORT, type PortMessage, type Response, type SqlOp, type SqlRequest, type WorkerStatus } from './protocol';

/** Asks the background to start the offscreen document that owns the database, if it isn't running. */
export const ENSURE_DB = 'onigi-reader:ensure-db';
/** The offscreen document asks the background to close it: idle for a while (docs/pc-reader.md 6.1). */
export const CLOSE_DB = 'onigi-reader:close-db';

/**
 * A `Database` whose statements run in the database worker, so every services/db function (queues, grading,
 * lists, search) runs unchanged on the PC (docs/pc-reader.md 6.3, the `sql` level). `send` delivers a request,
 * `listen` registers for the answers; `fail` ends every call still waiting (the connection closed).
 */
export function proxyDatabase(
  send: (request: SqlRequest) => void,
  listen: (onResponse: (response: Response) => void) => void,
): { database: Database; fail: (reason: string) => void } {
  let nextId = 1;
  const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
  let closed: string | null = null;
  listen((response) => {
    const call = pending.get(response.id);
    if (!call) return;
    pending.delete(response.id);
    if (response.ok) call.resolve(response.value);
    else call.reject(new Error(response.error));
  });
  const call = (op: SqlOp, sql: string, params: unknown[]) =>
    new Promise<unknown>((resolve, reject) => {
      if (closed) return reject(new Error(closed));
      const id = nextId++;
      pending.set(id, { resolve, reject });
      send({ id, kind: 'sql', op, sql, params: normalizeParams(params) });
    });
  const database = {
    getAllAsync: (sql: string, ...params: unknown[]) => call('all', sql, params),
    getFirstAsync: (sql: string, ...params: unknown[]) => call('first', sql, params),
    runAsync: (sql: string, ...params: unknown[]) => call('run', sql, params),
    execAsync: async (sql: string) => {
      await call('exec', sql, []);
    },
  } as Database;
  const fail = (reason: string) => {
    closed = reason;
    for (const { reject } of pending.values()) reject(new Error(reason));
    pending.clear();
  };
  return { database, fail };
}

/**
 * Connects an extension page (Study) to the database in the offscreen document, and once it is ready makes it the
 * database services/db reads (`getDatabase`).
 */
export async function startDatabase(): Promise<WorkerStatus> {
  try {
    await browser.runtime.sendMessage({ type: ENSURE_DB });
  } catch (error) {
    return { kind: 'failed', message: `The database couldn't start: ${error instanceof Error ? error.message : String(error)}` };
  }
  const port = browser.runtime.connect({ name: DB_PORT });
  return new Promise((resolve) => {
    let answer: ((response: Response) => void) | null = null;
    const { database, fail } = proxyDatabase(
      (request) => port.postMessage(request),
      (onResponse) => (answer = onResponse),
    );
    port.onMessage.addListener((message: PortMessage) => {
      if ('kind' in message) {
        if (message.status.kind === 'ready') {
          setDatabase(database);
          setDefaultAnalysis(
            (texts) => prepareMorphAnalysis(database, texts),
            () => loadStructure(database),
          );
        }
        resolve(message.status);
      } else answer?.(message);
    });
    port.onDisconnect.addListener(() => {
      fail('The connection to the database closed. Reload Onigi Reader.');
      resolve({ kind: 'failed', message: 'The database closed before it was ready.' });
    });
  });
}
