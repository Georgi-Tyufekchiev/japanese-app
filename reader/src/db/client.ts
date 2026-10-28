import { setDatabase } from '@/services/db/connection';
import type { Database } from '@/services/db/dbTypes';

import { normalizeParams } from './engine';
import type { Response, SqlOp, SqlRequest, WorkerStatus } from './protocol';

/** Something requests can be sent over: the worker today, a port to the offscreen document later (6.1). */
export interface Channel {
  postMessage(message: SqlRequest): void;
  onmessage: ((event: MessageEvent) => void) | null;
}

/**
 * A `Database` whose statements run in the database worker, so every services/db function (queues, grading,
 * lists, search) runs unchanged on the PC (docs/pc-reader.md 6.3, the `sql` level).
 */
export function proxyDatabase(channel: Channel): Database {
  let nextId = 1;
  const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
  channel.onmessage = (event: MessageEvent) => {
    const response = event.data as Response;
    const call = pending.get(response.id);
    if (!call) return;
    pending.delete(response.id);
    if (response.ok) call.resolve(response.value);
    else call.reject(new Error(response.error));
  };
  const send = (op: SqlOp, sql: string, params: unknown[]) =>
    new Promise<unknown>((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      channel.postMessage({ id, kind: 'sql', op, sql, params: normalizeParams(params) });
    });
  return {
    getAllAsync: (sql: string, ...params: unknown[]) => send('all', sql, params),
    getFirstAsync: (sql: string, ...params: unknown[]) => send('first', sql, params),
    runAsync: (sql: string, ...params: unknown[]) => send('run', sql, params),
    execAsync: async (sql: string) => {
      await send('exec', sql, []);
    },
  } as Database;
}

/** Starts the worker and, once it is ready, makes it the database services/db reads (`getDatabase`). */
export function startDatabase(): Promise<WorkerStatus> {
  const worker = new Worker(new URL('./db.worker.ts', import.meta.url), { type: 'module' });
  return new Promise((resolve) => {
    worker.onerror = (event) => resolve({ kind: 'failed', message: event.message || 'The database worker failed.' });
    worker.onmessage = (event: MessageEvent<WorkerStatus>) => {
      const status = event.data;
      if (status.kind === 'ready') setDatabase(proxyDatabase(worker));
      else worker.terminate();
      resolve(status);
    };
  });
}
