import { browser, type Browser } from 'wxt/browser';

import type { ApiResults } from './api';
import { ENSURE_DB } from './client';
import { DB_PORT, type ApiCall, type PortMessage } from './protocol';

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void };

/**
 * The `api` level for a content script (docs/pc-reader.md 6.3, 10.3): no SQL, only the overlay's calls. It connects
 * on the first call, and again after the offscreen document went away (the extension was reloaded or updated).
 */
export function apiClient() {
  let port: Browser.runtime.Port | null = null;
  let ready: Promise<void> | null = null;
  let nextId = 1;
  const pending = new Map<number, Pending>();

  const connect = (): Promise<void> => {
    ready ??= (async () => {
      await browser.runtime.sendMessage({ type: ENSURE_DB });
      const opened = browser.runtime.connect({ name: DB_PORT });
      await new Promise<void>((resolve, reject) => {
        opened.onMessage.addListener((message: PortMessage) => {
          if ('kind' in message) {
            if (message.status.kind === 'ready') resolve();
            else reject(new Error(message.status.kind === 'failed' ? message.status.message : 'The database is busy.'));
            return;
          }
          const call = pending.get(message.id);
          if (!call) return;
          pending.delete(message.id);
          if (message.ok) call.resolve(message.value);
          else call.reject(new Error(message.error));
        });
        opened.onDisconnect.addListener(() => {
          port = null;
          ready = null;
          for (const call of pending.values()) call.reject(new Error('The connection to Onigi Reader closed.'));
          pending.clear();
          reject(new Error('The connection to Onigi Reader closed.'));
        });
      });
      port = opened;
    })().catch((error: unknown) => {
      ready = null;
      throw error;
    });
    return ready;
  };

  return async function call<C extends ApiCall>(request: C): Promise<ApiResults[C['call']]> {
    await connect();
    return new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
      port!.postMessage({ id, kind: 'api', ...request });
    });
  };
}
