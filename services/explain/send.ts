import { fetch } from 'expo/fetch';

import type { ProviderId } from '@/utils/explain';
import { checkCall, hostUrl, keyHeader, problemOfError, versionHeaders, type AiProblem, type HttpCall } from '@/utils/explainModels';

import { withKey } from './keys';

/**
 * The requests that carry a key. `expo/fetch`, because it can refuse a redirect (React Native's own would take the key's
 * header to another host). What a service or an error says is never kept, shown or logged: it can quote the key. Only an
 * `AiProblem` comes out (`problemOfError` reads the body for a few known codes). Nothing is tried again.
 */

const REACH_MS = 6000;
const CHECK_MS = 15000;

async function timed<T>(ms: number, task: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await task(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

/** Whether the service answers at all, asked without the key: an offline tap then costs nothing of the limit. */
export async function reachable(p: ProviderId): Promise<boolean> {
  try {
    await timed(REACH_MS, (signal) => fetch(hostUrl(p), { method: 'GET', credentials: 'omit', signal }));
    return true;
  } catch {
    return false;
  }
}

export interface Sent {
  /** Null: nothing was sent, or no answer came. */
  status: number | null;
  /** False: the key could not be read, so nothing left the phone. */
  sent: boolean;
  json: unknown;
  problem: AiProblem | null;
}

/** Sends the request the reservation was made for, with the key. */
export async function send(reservation: number, p: ProviderId, call: HttpCall, timeoutMs: number): Promise<Sent> {
  if (!Number.isInteger(reservation) || reservation < 1 || !call.url.startsWith(hostUrl(p))) return { status: null, sent: false, json: null, problem: 'bad' };
  const used = await withKey(p, async (key): Promise<Sent> => {
    let status: number | null = null;
    let late = false;
    try {
      return await timed(timeoutMs, async (signal) => {
        signal.addEventListener('abort', () => (late = true));
        const response = await fetch(call.url, {
          method: 'POST',
          headers: { ...call.headers, ...keyHeader(p, key) },
          body: call.body,
          redirect: 'error',
          credentials: 'omit',
          signal,
        });
        status = response.status;
        if (response.redirected) return { status: null, sent: true, json: null, problem: 'bad' };
        if (status < 200 || status >= 300) {
          const body = await response.json().catch(() => null);
          return { status, sent: true, json: null, problem: problemOfError(p, status, body) };
        }
        return { status, sent: true, json: (await response.json()) as unknown, problem: null };
      });
    } catch {
      // An answer that began and cannot be read, or none at all.
      return { status, sent: true, json: null, problem: late ? 'timeout' : status === null ? 'offline' : 'bad' };
    }
  });
  return used.ok ? used.value : { status: null, sent: false, json: null, problem: used.problem };
}

/** Asks for the free list of models. 'unknown' when the answer says nothing about the key. */
export async function checkKey(p: ProviderId, key: string): Promise<'ok' | 'wrong' | 'unknown'> {
  try {
    const response = await timed(CHECK_MS, (signal) =>
      fetch(checkCall(p), { method: 'GET', headers: { ...versionHeaders(p), ...keyHeader(p, key.trim()) }, redirect: 'error', credentials: 'omit', signal }),
    );
    if (response.redirected) return 'unknown';
    if (response.status >= 200 && response.status < 300) return 'ok';
    // Gemini answers 400 to a key that is not one.
    return response.status === 401 || (p === 'gemini' && response.status === 400) ? 'wrong' : 'unknown';
  } catch {
    return 'unknown';
  }
}
