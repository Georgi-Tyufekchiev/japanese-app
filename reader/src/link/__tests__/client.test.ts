import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';

import { parseBackupSnapshot, type BackupSnapshot } from '@/services/db/backupFormat';
import { mergeSnapshots } from '@/services/db/syncMerge';
import { checkCompat, decodeLinkMessage, encodeLinkMessage, localCompat, parseLinkSnapshot, type LinkMessage } from '@/services/db/syncCompat';
import { decodeFrame, encodeFrame } from '@/utils/link';

import { linkUrl, runLinkConnection, type LinkDeps, type LinkSocket } from '../client';

/**
 * The reader's link client against a fake KanjiApp: a WebSocket server in Node running the phone's side (as
 * services/link.ts does over the native listener), with an in-memory merge.
 */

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
  sockets: WebSocket[];
  /** Sends the phone's data (its Sync now) on every connection. */
  syncNow(): void;
  close(): Promise<void>;
}

const servers: FakePhone[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => s.close()));
});

async function fakePhone(options: { compat?: typeof compat } = {}): Promise<FakePhone> {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const send = (socket: WebSocket, message: LinkMessage) => socket.send(encodeFrame(encodeLinkMessage(message)));
  const phone: FakePhone = {
    port: (server.address() as { port: number }).port,
    data: snapshot('Phone list', '雨'),
    sockets: [],
    syncNow() {
      for (const socket of phone.sockets) send(socket, { type: 'snapshot', device: 'iPhone', compat, snapshot: phone.data });
    },
    close: () =>
      new Promise((resolve) => {
        for (const socket of phone.sockets) socket.terminate();
        server.close(() => resolve());
      }),
  };
  server.on('connection', (socket) => {
    phone.sockets.push(socket);
    socket.on('message', (data: Buffer) => {
      const message = decodeLinkMessage(decodeFrame(new Uint8Array(data)));
      const check = checkCompat(options.compat ?? compat, message.compat, { mine: 'KanjiApp', theirs: 'Onigi Reader' });
      if (!check.ok) return send(socket, { type: 'refused', device: 'iPhone', compat: options.compat ?? compat });
      if (!message.snapshot) return;
      phone.data = mergeSnapshots(phone.data, parseLinkSnapshot(message));
      if (message.type === 'snapshot') send(socket, { type: 'merged', device: 'iPhone', compat, snapshot: phone.data });
    });
  });
  servers.push(phone);
  return phone;
}

function pc(data = snapshot('PC list', '晴')) {
  const state = { data, applied: 0 };
  const deps: LinkDeps = {
    connect: (url) => new WebSocket(url) as unknown as LinkSocket,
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
  it("syncs both ways: each side ends with the other one's data", async () => {
    const phone = await fakePhone();
    const { state, deps } = pc();
    const outcome = await runLinkConnection(`ws://127.0.0.1:${phone.port}`, deps, () => {
      for (const socket of phone.sockets) socket.close(); // the phone app goes to the background
    });
    expect(outcome.kind).toBe('synced');
    expect(lists(phone.data)).toEqual(['PC list', 'Phone list']);
    expect(lists(state.data)).toEqual(['PC list', 'Phone list']);
    expect(state.applied).toBe(1);
  });

  it("answers the phone's Sync now while connected", async () => {
    const phone = await fakePhone();
    const { state, deps } = pc();
    let synced = 0;
    const done = runLinkConnection(`ws://127.0.0.1:${phone.port}`, deps, () => {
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

  it('is refused when the backup formats differ, naming the app to update', async () => {
    const phone = await fakePhone({ compat: { ...compat, backup: compat.backup + 1 } });
    const { state, deps } = pc();
    const outcome = await runLinkConnection(`ws://127.0.0.1:${phone.port}`, deps);
    expect(outcome).toEqual({ kind: 'refused', message: "Update Onigi Reader: the two can't read each other's data yet." });
    expect(state.applied).toBe(0);
  });

  it('refuses a newer format with its message, without trying to read the snapshot', async () => {
    const phone = await fakePhone();
    const { state, deps } = pc();
    const outcome = await runLinkConnection(`ws://127.0.0.1:${phone.port}`, deps, () => {
      // The phone, now a newer build, sends a snapshot this reader's parser doesn't know.
      for (const socket of phone.sockets) {
        socket.send(encodeFrame(JSON.stringify({ type: 'snapshot', device: 'iPhone', compat: { ...compat, backup: compat.backup + 1 }, snapshot: { format: 'kanjiapp-backup', version: 99 } })));
      }
    });
    expect(outcome).toEqual({ kind: 'refused', message: "Update Onigi Reader: the two can't read each other's data yet." });
    expect(state.applied).toBe(1);
  });

  it('closes when the link is turned off', async () => {
    const phone = await fakePhone();
    const { deps } = pc();
    const controller = new AbortController();
    const outcome = await runLinkConnection(`ws://127.0.0.1:${phone.port}`, deps, () => controller.abort(), controller.signal);
    expect(outcome.kind).toBe('synced');
    await new Promise((r) => setTimeout(r, 50));
    expect(phone.sockets.every((s) => s.readyState !== WebSocket.OPEN)).toBe(true);
  });

  it('reports a phone that is not there as unreachable', async () => {
    const phone = await fakePhone();
    const port = phone.port;
    await phone.close();
    servers.length = 0;
    const { deps } = pc();
    expect((await runLinkConnection(`ws://127.0.0.1:${port}`, deps)).kind).toBe('unreachable');
  });
});
