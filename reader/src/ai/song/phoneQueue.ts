import { sameAsk, type SongAsk, type SongProgress, type SongReason, type SongsFromPc, type SongsFromPhone } from '@/utils/songWire';

import type { PhoneRunMessage, PhoneRunReply, PhoneRunResult } from './phoneMessages';

/**
 * The songs the phone wants, one at a time and in order (docs/songs.md 18). Runs in the offscreen document; each song is
 * a port to the background script, pinged so Chrome keeps that alive. A phone that goes away stops nothing; a song it no
 * longer wants is stopped. Kept in memory only: the phone says the whole list again, and a finished song is stored.
 */

export const PHONE_PING_MS = 20_000;
/** No answer for this long: the background script is gone. */
export const PHONE_SILENT_MS = 45_000;
const TICK_MS = 5_000;
export const BLOCKED_RETRY_MS = 60_000;
/** Never sooner after a blocked try, whatever the phone asks. */
export const BLOCKED_MIN_MS = 15_000;
/** Runs again after the background script died. */
export const RERUNS = 3;
/** About two `state` messages a second at most. */
const STATE_GAP_MS = 500;

/** The part of a `runtime.Port` this uses. */
export interface PhonePort {
  postMessage(message: PhoneRunMessage): void;
  disconnect(): void;
  onMessage: { addListener(listener: (message: unknown) => void): void };
  onDisconnect: { addListener(listener: () => void): void };
}

export interface PhoneQueueDeps {
  connect(): PhonePort;
  now?: () => number;
  setTimeout?: (go: () => void, ms: number) => unknown;
  clearTimeout?: (timer: unknown) => void;
}

interface Run {
  ask: SongAsk;
  port: PhonePort;
  done: number;
  total: number;
  /** Said until this try gets somewhere, so a retry doesn't flicker to "running". */
  was: SongReason | null;
  timer: unknown;
}

type Ended = Exclude<PhoneRunResult, { kind: 'blocked' }>;
/** A blocked reason holds for the whole PC, so it holds up the whole queue. */
interface Blocked {
  reason: SongReason | 'queued';
  at: number;
  retryAt: number;
}

const keyOf = (ask: SongAsk) => `${ask.source} ${ask.song}`;

export function createPhoneQueue(deps: PhoneQueueDeps) {
  const now = deps.now ?? (() => Date.now());
  const later = deps.setTimeout ?? ((go: () => void, ms: number) => setTimeout(go, ms));
  const cancel = deps.clearTimeout ?? ((timer: unknown) => clearTimeout(timer as ReturnType<typeof setTimeout>));

  let wanted: SongAsk[] = [];
  const ended = new Map<string, Ended>();
  /** Times the background script died on a song. */
  const died = new Map<string, number>();
  let run: Run | null = null;
  let blocked: Blocked | null = null;
  let retryTimer: unknown = null;

  let send: ((message: SongsFromPc) => void) | null = null;
  /** This connection has had its `want`: only then is there anything to say. */
  let asked = false;
  let said = '';
  let saidAt = -Infinity;
  let sayTimer: unknown = null;

  const waiting = () => wanted.filter((ask) => !ended.has(keyOf(ask)));

  function progress(): SongProgress[] {
    const head = waiting()[0];
    return wanted.flatMap((ask): SongProgress[] => {
      const at = (state: SongProgress['state'], reason: SongReason | null = null, done = 0, total = 0) => [{ ...ask, state, done, total, reason }];
      const result = ended.get(keyOf(ask));
      // Its file follows.
      if (result?.kind === 'file') return at('running');
      if (result) return at('failed', result.reason);
      if (run && sameAsk(run.ask, ask)) return run.was ? at('blocked', run.was) : at('running', null, run.done, run.total);
      if (!run && blocked && blocked.reason !== 'queued' && head && sameAsk(head, ask)) return at('blocked', blocked.reason);
      return at('queued');
    });
  }

  function post(message: SongsFromPc): void {
    try {
      send?.(message);
    } catch {
      // The connection is gone; its `closed` says so.
    }
  }

  function quiet(): void {
    if (sayTimer !== null) cancel(sayTimer);
    sayTimer = null;
  }

  /** `answer`: to a `want`, said whatever it was before. `news`: before a file, so it doesn't wait its half second. */
  function say(why?: 'answer' | 'news'): void {
    if (!send || !asked) return;
    const message: SongsFromPc = { op: 'state', songs: progress() };
    const text = JSON.stringify(message);
    if (why !== 'answer' && text === said) return;
    if (!why) {
      const wait = saidAt + STATE_GAP_MS - now();
      if (wait > 0) {
        sayTimer ??= later(() => {
          sayTimer = null;
          say();
        }, wait);
        return;
      }
    }
    quiet();
    said = text;
    saidAt = now();
    post(message);
  }

  function sendFile(ask: SongAsk): void {
    const result = ended.get(keyOf(ask));
    if (asked && result?.kind === 'file') post({ op: 'file', source: ask.source, song: ask.song, text: result.text });
  }

  /** Lets the run's port go, which stops whatever it was doing. */
  function release(): void {
    if (!run) return;
    const { port, timer } = run;
    run = null;
    cancel(timer);
    try {
      port.disconnect();
    } catch {
      // Gone already.
    }
  }

  function finish(ask: SongAsk, result: PhoneRunResult): void {
    release();
    died.delete(keyOf(ask));
    if (result.kind === 'blocked') {
      const wait = result.reason === 'queued' ? BLOCKED_MIN_MS : BLOCKED_RETRY_MS;
      blocked = { reason: result.reason, at: now(), retryAt: now() + wait };
    } else {
      blocked = null;
      ended.set(keyOf(ask), result);
      say('news');
      sendFile(ask);
    }
    pump();
    say();
  }

  /** The background script is gone: the same song again, a few times. */
  function lost(ask: SongAsk): void {
    const times = (died.get(keyOf(ask)) ?? 0) + 1;
    if (times > RERUNS) return finish(ask, { kind: 'failed', reason: 'failed' });
    release();
    died.set(keyOf(ask), times);
    pump();
    say();
  }

  function start(ask: SongAsk, was: SongReason | null): void {
    let port: PhonePort;
    try {
      port = deps.connect();
    } catch {
      return finish(ask, { kind: 'failed', reason: 'failed' });
    }
    const current: Run = { ask, port, done: 0, total: 0, was, timer: null };
    run = current;
    let heard = now();
    let pinged = heard;
    let ticked = heard;
    port.onMessage.addListener((data: unknown) => {
      if (run !== current) return;
      heard = now();
      const message = data as PhoneRunReply;
      if (message.type === 'progress') {
        current.done = message.done;
        current.total = message.total;
        current.was = null;
        blocked = null;
        say();
      } else if (message.type === 'end') finish(ask, message.result);
    });
    port.onDisconnect.addListener(() => {
      if (run === current) lost(ask);
    });
    const tick = () => {
      const time = now();
      // Timers held back: the silence then was ours.
      if (time - ticked > 3 * TICK_MS) heard = time;
      ticked = time;
      if (time - heard >= PHONE_SILENT_MS) return lost(ask);
      if (time - pinged >= PHONE_PING_MS) {
        pinged = time;
        try {
          port.postMessage({ type: 'ping' });
        } catch {
          return lost(ask);
        }
      }
      current.timer = later(tick, TICK_MS);
    };
    current.timer = later(tick, TICK_MS);
    try {
      port.postMessage({ type: 'start', source: ask.source, song: ask.song });
    } catch {
      lost(ask);
    }
  }

  function pump(): void {
    if (retryTimer !== null) cancel(retryTimer);
    retryTimer = null;
    if (run) return;
    const next = waiting()[0];
    if (!next) return;
    if (!blocked) return start(next, null);
    // A retry waits for the phone; waiting for the PC's own song to end does not.
    if (!asked && blocked.reason !== 'queued') return;
    const wait = blocked.retryAt - now();
    if (wait <= 0) return start(next, blocked.reason === 'queued' ? null : blocked.reason);
    retryTimer = later(() => {
      retryTimer = null;
      pump();
      say();
    }, wait);
  }

  return {
    open(to: (message: SongsFromPc) => void): void {
      send = to;
      asked = false;
      said = '';
      quiet();
    },
    message({ songs }: SongsFromPhone): void {
      wanted = songs;
      asked = true;
      const keys = new Set(songs.map(keyOf));
      for (const map of [ended, died]) for (const key of map.keys()) if (!keys.has(key)) map.delete(key);
      if (run && !keys.has(keyOf(run.ask))) release();
      // Asked again: a blocked try goes as soon as it may.
      if (blocked) blocked.retryAt = Math.min(blocked.retryAt, blocked.at + BLOCKED_MIN_MS);
      if (!waiting().length) blocked = null;
      pump();
      say('answer');
      songs.forEach(sendFile);
    },
    closed(): void {
      send = null;
      asked = false;
      quiet();
      // A retry waits for the phone.
      pump();
    },
    /** A song runs, or waits for nothing but its turn: the offscreen document stays. */
    busy: (): boolean => run !== null || (waiting().length > 0 && (!blocked || blocked.reason === 'queued')),
  };
}

export type PhoneQueue = ReturnType<typeof createPhoneQueue>;
