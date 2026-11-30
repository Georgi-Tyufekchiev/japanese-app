import { browser, type Browser } from 'wxt/browser';

import type { ApiResults } from './api';
import { ENSURE_DB } from './client';
import { DB_PORT, type ApiCall, type PortMessage } from './protocol';

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void };

const CLOSED = 'The connection to Onigi Reader closed.';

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
    let opened: Browser.runtime.Port | null = null;
    ready ??= (async () => {
      await browser.runtime.sendMessage({ type: ENSURE_DB });
      const mine = browser.runtime.connect({ name: DB_PORT });
      opened = mine;
      await new Promise<void>((resolve, reject) => {
        mine.onMessage.addListener((message: PortMessage) => {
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
        mine.onDisconnect.addListener(() => {
          port = null;
          ready = null;
          for (const call of pending.values()) call.reject(new Error(CLOSED));
          pending.clear();
          reject(new Error(CLOSED));
        });
      });
      port = mine;
    })().catch((error: unknown) => {
      ready = null;
      // A busy or failed database leaves no port behind to pile up on every later call.
      opened?.disconnect();
      throw error;
    });
    return ready;
  };

  const send = async <C extends ApiCall>(request: C): Promise<ApiResults[C['call']]> => {
    await connect();
    return new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
      port!.postMessage({ id, kind: 'api', ...request });
    });
  };

  return async function call<C extends ApiCall>(request: C): Promise<ApiResults[C['call']]> {
    try {
      return await send(request);
    } catch (error) {
      // The offscreen document closed (idle, docs/pc-reader.md 6.1) as the call went out: once more starts it again.
      if (error instanceof Error && error.message === CLOSED) return send(request);
      throw error;
    }
  };
}
