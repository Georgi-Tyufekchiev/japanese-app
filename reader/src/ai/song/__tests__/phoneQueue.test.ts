import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SongAsk, SongsFromPc } from '@/utils/songWire';

import type { PhoneRunMessage, PhoneRunReply, PhoneRunResult } from '../phoneMessages';
import { createPhoneQueue, type PhonePort } from '../phoneQueue';

/** The queue against pretend background scripts, one per port, on fake timers. */

const ask = (n: number): SongAsk => ({ source: `lrclib:${n}`, song: String(n).repeat(64) });
const A = ask(1);
const B = ask(2);

function setup() {
  const ports: ReturnType<typeof background>[] = [];
  function background() {
    const heard: ((m: unknown) => void)[] = [];
    const dead: (() => void)[] = [];
    const side = {
      got: [] as PhoneRunMessage[],
      closed: false,
      /** Answers pings, as a live script does. */
      alive: true,
      reply: (m: PhoneRunReply) => heard.forEach((l) => l(m)),
      progress: (done: number, total: number) => side.reply({ type: 'progress', done, total }),
      end: (result: PhoneRunResult) => side.reply({ type: 'end', result }),
      die: () => dead.forEach((l) => l()),
      port: {
        postMessage: (m: PhoneRunMessage) => {
          side.got.push(m);
          if (m.type === 'ping' && side.alive) side.reply({ type: 'pong' });
        },
        disconnect: () => {
          side.closed = true;
        },
        onMessage: { addListener: (l: (m: unknown) => void) => heard.push(l) },
        onDisconnect: { addListener: (l: () => void) => dead.push(l) },
      } satisfies PhonePort,
    };
    return side;
  }
  const queue = createPhoneQueue({
    connect: () => {
      ports.push(background());
      return ports.at(-1)!.port;
    },
  });
  const sent: SongsFromPc[] = [];
  const phone = {
    come: () => queue.open((m) => sent.push(m)),
    leave: () => queue.closed(),
    want: (...songs: SongAsk[]) => queue.message({ op: 'want', songs }),
  };
  const state = () => {
    const last = sent.filter((m) => m.op === 'state').at(-1);
    return last?.op === 'state' ? last.songs.map((s) => [s.source, s.state, s.reason, s.done, s.total]) : null;
  };
  const files = () => sent.flatMap((m) => (m.op === 'file' ? [m.source] : []));
  const started = () => ports.map((p) => (p.got[0] as { source: string }).source);
  return { queue, ports, sent, phone, state, files, started, at: () => ports.at(-1)! };
}

const file: PhoneRunResult = { kind: 'file', text: 'the file' };
const tick = (ms: number) => vi.advanceTimersByTime(ms);

describe('the phone’s songs, one at a time', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('starts nothing until a want, then goes in order and hands over each file', () => {
    const t = setup();
    t.phone.come();
    tick(120_000);
    expect(t.ports).toHaveLength(0);
    expect(t.sent).toEqual([]);

    t.phone.want(A, B);
    expect(t.started()).toEqual(['lrclib:1']);
    expect(t.at().got[0]).toEqual({ type: 'start', ...A });
    expect(t.state()).toEqual([
      ['lrclib:1', 'running', null, 0, 0],
      ['lrclib:2', 'queued', null, 0, 0],
    ]);
    tick(1000);
    t.at().progress(3, 8);
    expect(t.state()![0]).toEqual(['lrclib:1', 'running', null, 3, 8]);

    t.at().end(file);
    expect(t.ports[0].closed).toBe(true);
    expect(t.files()).toEqual(['lrclib:1']);
    expect(t.started()).toEqual(['lrclib:1', 'lrclib:2']);
    expect(t.queue.busy()).toBe(true);
    t.at().end({ kind: 'failed', reason: 'lyrics' });
    tick(1000);
    expect(t.state()![1]).toEqual(['lrclib:2', 'failed', 'lyrics', 0, 0]);
    expect(t.queue.busy()).toBe(false);

    // Still wanted: the file again, with no new run.
    t.phone.want(A, B);
    expect(t.files()).toEqual(['lrclib:1', 'lrclib:1']);
    expect(t.ports).toHaveLength(2);
    // Taken in, then asked again: it is made again.
    t.phone.want();
    expect(t.state()).toEqual([]);
    t.phone.want(A);
    expect(t.ports).toHaveLength(3);
  });

  it('stops a running song the phone no longer wants, and drops a waiting one', () => {
    const t = setup();
    t.phone.come();
    t.phone.want(A, B, ask(3));
    t.phone.want(A, ask(3));
    expect(t.ports[0].closed).toBe(false);
    t.phone.want(ask(3));
    expect(t.ports[0].closed).toBe(true);
    expect(t.started()).toEqual(['lrclib:1', 'lrclib:3']);
    t.phone.want();
    expect(t.at().closed).toBe(true);
    expect(t.queue.busy()).toBe(false);
  });

  it('goes on without the phone, which gets the file when it is back', () => {
    const t = setup();
    t.phone.come();
    t.phone.want(A, B);
    t.phone.leave();
    const before = t.sent.length;
    t.at().end(file);
    t.at().end(file);
    expect(t.sent).toHaveLength(before);
    expect(t.started()).toEqual(['lrclib:1', 'lrclib:2']);
    t.phone.come();
    t.phone.want(A, B);
    expect(t.files()).toEqual(['lrclib:1', 'lrclib:2']);
  });

  it('waits out a blocked PC: every minute with the phone there, at once on a want but never within 15 s', () => {
    const t = setup();
    t.phone.come();
    t.phone.want(A, B);
    t.at().end({ kind: 'blocked', reason: 'ollama' });
    tick(1000);
    expect(t.state()).toEqual([
      ['lrclib:1', 'blocked', 'ollama', 0, 0],
      ['lrclib:2', 'queued', null, 0, 0],
    ]);
    expect(t.queue.busy()).toBe(false);
    tick(58_000);
    expect(t.ports).toHaveLength(1);
    tick(2000);
    expect(t.started()).toEqual(['lrclib:1', 'lrclib:1']);
    // Said as blocked until the try gets somewhere.
    t.phone.want(A, B);
    expect(t.state()![0].slice(1, 3)).toEqual(['blocked', 'ollama']);

    t.at().end({ kind: 'blocked', reason: 'ollama' });
    t.phone.want(A, B);
    tick(14_000);
    expect(t.ports).toHaveLength(2);
    tick(1000);
    expect(t.ports).toHaveLength(3);

    t.at().end({ kind: 'blocked', reason: 'model' });
    t.phone.leave();
    tick(10 * 60_000);
    expect(t.ports).toHaveLength(3);
    t.phone.come();
    expect(t.ports).toHaveLength(3);
    t.phone.want(A, B);
    expect(t.ports).toHaveLength(4);
    t.at().progress(1, 4);
    tick(1000);
    expect(t.state()![0]).toEqual(['lrclib:1', 'running', null, 1, 4]);
  });

  it('waits its turn behind a song prepared on the PC, phone or not', () => {
    const t = setup();
    t.phone.come();
    t.phone.want(A);
    t.at().end({ kind: 'blocked', reason: 'queued' });
    tick(1000);
    expect(t.state()).toEqual([['lrclib:1', 'queued', null, 0, 0]]);
    expect(t.queue.busy()).toBe(true);
    t.phone.leave();
    tick(14_000);
    expect(t.ports).toHaveLength(2);
  });

  it('runs a song again when the background script dies or falls silent, three times', () => {
    const t = setup();
    t.phone.come();
    t.phone.want(A, B);
    t.at().die();
    expect(t.started()).toEqual(['lrclib:1', 'lrclib:1']);
    // Silent: no pong.
    t.at().alive = false;
    tick(65_000);
    expect(t.ports[1].closed).toBe(true);
    expect(t.ports).toHaveLength(3);
    t.at().die();
    t.at().die();
    expect(t.started()).toEqual(['lrclib:1', 'lrclib:1', 'lrclib:1', 'lrclib:1', 'lrclib:2']);
    tick(1000);
    expect(t.state()![0]).toEqual(['lrclib:1', 'failed', 'failed', 0, 0]);
  });

  it('pings a long run, which stays', () => {
    const t = setup();
    t.phone.come();
    t.phone.want(A);
    tick(5 * 60_000);
    expect(t.ports).toHaveLength(1);
    expect(t.at().got.filter((m) => m.type === 'ping').length).toBeGreaterThanOrEqual(14);
  });

  it('says nothing twice unless asked, and no more than about two states a second', () => {
    const t = setup();
    t.phone.come();
    t.phone.want(A);
    tick(1000);
    const before = t.sent.length;
    for (let i = 1; i <= 8; i++) {
      t.at().progress(i, 8);
      tick(50);
    }
    tick(2000);
    expect(t.sent.length - before).toBeLessThanOrEqual(2);
    expect(t.state()![0]).toEqual(['lrclib:1', 'running', null, 8, 8]);
    const now = t.sent.length;
    t.at().progress(8, 8);
    tick(2000);
    expect(t.sent).toHaveLength(now);
    t.phone.want(A);
    expect(t.sent).toHaveLength(now + 1);
  });
});
