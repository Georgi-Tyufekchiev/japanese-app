import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';

import { parseBackupSnapshot, type BackupSnapshot } from '@/services/db/backupFormat';
import { mergeSnapshots } from '@/services/db/syncMerge';
import { checkCompat, decodeLinkMessage, encodeLinkMessage, localCompat, type LinkMessage } from '@/services/db/syncCompat';
import { HandshakeGuard, LinkError, LinkSession } from '@/utils/link';

import { linkUrl, runLinkConnection, type LinkDeps, type LinkSocket } from '../client';

/**
 * The reader's link client against a fake KanjiApp: a WebSocket server in Node running the phone's side of the
 * shared protocol (as services/link.ts does over the native listener), with an in-memory merge.
 */

const SECRET = 'ABCD-EFGH-JKLM-NP23';
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const compat = localCompat('2026-10-26');

const snapshot = (list: string, kanji: string): BackupSnapshot =>
  parseBackupSnapshot(
    JSON.stringify({
      format: 'kanjiapp-backup',
      version: 1,
      exportedAt: '2026-10-20T10:00:00.000Z',
      leitner: [],
      srsItems: [],
      customSentences: [],
      customLists: [{ name: list, createdAt: '2026-10-20T10:00:00.000Z', kanji: [kanji] }],
    }),
  );

interface FakePhone {
  port: number;
  data: BackupSnapshot;
  failures: number;
  /** Every frame the PC sent, raw. */
  seen: Uint8Array[];
  sockets: WebSocket[];
  /** Sends the phone's data (its Sync now) on every ready connection. */
  syncNow(): void;
  close(): Promise<void>;
}

const servers: FakePhone[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => s.close()));
});

async function fakePhone(options: { secret?: string; compat?: typeof compat; data?: BackupSnapshot } = {}): Promise<FakePhone> {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const guard = new HandshakeGuard();
  const sessions = new Map<WebSocket, LinkSession>();
  const phone: FakePhone = {
    port: (server.address() as { port: number }).port,
    data: options.data ?? snapshot('Phone list', '雨'),
    failures: 0,
    seen: [],
    sockets: [],
    syncNow() {
      for (const [socket, session] of sessions) {
        if (session.ready) socket.send(session.seal(encodeLinkMessage({ type: 'snapshot', device: 'iPhone', compat, snapshot: phone.data })));
      }
    },
    close: () =>
      new Promise((resolve) => {
        for (const socket of phone.sockets) socket.terminate();
        server.close(() => resolve());
      }),
  };
  server.on('connection', (socket) => {
    phone.sockets.push(socket);
    const session = new LinkSession('phone', options.secret ?? SECRET, random);
    sessions.set(socket, session);
    const reply = (message: LinkMessage) => socket.send(session.seal(encodeLinkMessage(message)));
    socket.on('message', (data: Buffer) => {
      const bytes = new Uint8Array(data);
      phone.seen.push(bytes);
      try {
        const result = session.receive(bytes);
        if (result.reply) socket.send(result.reply);
        if (result.message === undefined) return;
        const message = decodeLinkMessage(result.message);
        const check = checkCompat(options.compat ?? compat, message.compat, { mine: 'KanjiApp', theirs: 'Onigi Reader' });
        if (!check.ok) return reply({ type: 'refused', device: 'iPhone', compat: options.compat ?? compat });
        if (!message.snapshot) return;
        phone.data = mergeSnapshots(phone.data, message.snapshot);
        if (message.type === 'snapshot') reply({ type: 'merged', device: 'iPhone', compat, snapshot: phone.data });
      } catch (error) {
        if (error instanceof LinkError && !session.ready) {
          phone.failures += 1;
          guard.fail(Date.now());
        }
        socket.close();
      }
    });
  });
  servers.push(phone);
  return phone;
}

function pc(data = snapshot('PC list', '晴')) {
  const state = { data, applied: 0 };
  const deps: LinkDeps = {
    connect: (url) => new WebSocket(url) as unknown as LinkSocket,
    random,
    compat,
    snapshot: async () => state.data,
    apply: async (remote) => {
      state.data = mergeSnapshots(state.data, remote);
      return state.data;
    },
    applied: () => {
      state.applied += 1;
    },
  };
  return { state, deps };
}

const lists = (s: BackupSnapshot) => s.customLists.map((l) => l.name).sort();

describe('linkUrl', () => {
  it('takes an address on the home network, with or without the port', () => {
    expect(linkUrl('192.168.1.23')).toBe('ws://192.168.1.23:8765');
    expect(linkUrl(' 10.0.0.4:9000 ')).toBe('ws://10.0.0.4:9000');
    expect(linkUrl('iphone.local')).toBe('ws://iphone.local:8765');
    expect(linkUrl('example.com')).toBeNull();
    expect(linkUrl('8.8.8.8')).toBeNull();
  });
});

describe('runLinkConnection', () => {
  it('syncs both ways: each side ends with the other one\'s data', async () => {
    const phone = await fakePhone();
    const { state, deps } = pc();
    let synced = 0;
    const done = runLinkConnection(`ws://127.0.0.1:${phone.port}`, SECRET, deps, () => {
      synced += 1;
      if (synced === 1) for (const socket of phone.sockets) socket.close(); // the phone app goes to the background
    });
    const outcome = await done;
    expect(outcome.kind).toBe('synced');
    expect(lists(phone.data)).toEqual(['PC list', 'Phone list']);
    expect(lists(state.data)).toEqual(['PC list', 'Phone list']);
    expect(state.applied).toBe(1);
  });

  it("answers the phone's Sync now while connected", async () => {
    const phone = await fakePhone();
    const { state, deps } = pc();
    let synced = 0;
    const done = runLinkConnection(`ws://127.0.0.1:${phone.port}`, SECRET, deps, () => {
      synced += 1;
      if (synced === 1) {
        phone.data = mergeSnapshots(phone.data, snapshot('Added on the phone', '雪'));
        phone.syncNow();
      } else for (const socket of phone.sockets) socket.close();
    });
    expect((await done).kind).toBe('synced');
    expect(lists(state.data)).toContain('Added on the phone');
    expect(state.applied).toBe(2);
  });

  it('is rejected with the wrong secret, and nothing is read or changed', async () => {
    const phone = await fakePhone({ secret: 'ZZZZ-ZZZZ-ZZZZ-ZZZZ' });
    const { state, deps } = pc();
    const outcome = await runLinkConnection(`ws://127.0.0.1:${phone.port}`, SECRET, deps);
    expect(outcome.kind).toBe('rejected');
    expect(phone.failures).toBe(1);
    expect(lists(phone.data)).toEqual(['Phone list']);
    expect(state.applied).toBe(0);
    // The PC's frames never carry its data in the clear (only the hello and the proof were sent).
    expect(phone.seen).toHaveLength(2);
    expect(phone.seen.map((f) => new TextDecoder().decode(f)).join('')).not.toContain('PC list');
  });

  it('never sends data readable on the wire', async () => {
    const phone = await fakePhone();
    const { deps } = pc();
    await runLinkConnection(`ws://127.0.0.1:${phone.port}`, SECRET, deps, () => {
      for (const socket of phone.sockets) socket.close();
    });
    const wire = phone.seen.map((f) => Buffer.from(f).toString('latin1')).join('');
    expect(wire).not.toContain('PC list');
    expect(wire).not.toContain('kanjiapp-backup');
  });

  it('is refused when the backup formats differ, naming the app to update', async () => {
    const phone = await fakePhone({ compat: { ...compat, backup: compat.backup + 1 } });
    const { state, deps } = pc();
    const outcome = await runLinkConnection(`ws://127.0.0.1:${phone.port}`, SECRET, deps);
    expect(outcome).toEqual({ kind: 'refused', message: "Update Onigi Reader: the two can't read each other's data yet." });
    expect(state.applied).toBe(0);
  });

  it('reports a phone that is not there as unreachable', async () => {
    const phone = await fakePhone();
    const port = phone.port;
    await phone.close();
    servers.length = 0;
    const { deps } = pc();
    expect((await runLinkConnection(`ws://127.0.0.1:${port}`, SECRET, deps)).kind).toBe('unreachable');
  });
});
