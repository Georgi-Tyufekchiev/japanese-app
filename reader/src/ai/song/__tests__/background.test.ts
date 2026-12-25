import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AI_SETTINGS_KEY, DEFAULT_AI_SETTINGS } from '../../translate';
import { readPortMessage, readSongRequest, SONG_PREP_CLEANUP_MESSAGE, SONG_PREP_PORT, SONG_PREP_REMOVE_MESSAGE, SONG_PREP_STATUS_MESSAGE } from '../messages';
import { fakeServer, LINES, song } from './fakes';

/** The wiring, with a pretend browser: who is heard, and that nothing but `start` reaches Ollama. */
type Listener = (value: unknown) => void;
const connects: ((port: unknown) => void)[] = [];
vi.mock('wxt/browser', () => ({
  browser: {
    runtime: { id: 'onigi', onConnect: { addListener: (l: (port: unknown) => void) => connects.push(l) } },
    storage: { local: { get: async () => ({ [AI_SETTINGS_KEY]: { ...DEFAULT_AI_SETTINGS, enabled: true } }) } },
  },
}));

const sender = { id: 'onigi', tab: {}, url: 'https://www.youtube.com/watch?v=x' };

function connect(name = SONG_PREP_PORT, from: object = sender) {
  const listeners: Listener[] = [];
  const closers: (() => void)[] = [];
  const posted: { type: string; status?: { state: string }; token?: string }[] = [];
  const port = {
    name,
    sender: from,
    disconnect: vi.fn(),
    postMessage: (message: (typeof posted)[number]) => posted.push(message),
    onMessage: { addListener: (l: Listener) => listeners.push(l) },
    onDisconnect: { addListener: (l: () => void) => closers.push(l) },
  };
  connects.forEach((l) => l(port));
  return { port, posted, send: (m: unknown) => listeners.forEach((l) => l(m)), close: () => closers.forEach((l) => l()), heard: () => listeners.length };
}

async function load() {
  const wiring = await import('../background');
  wiring.watchSongPort();
  return wiring;
}

describe('the song preparation’s background side', () => {
  beforeEach(() => {
    vi.resetModules();
    connects.length = 0;
    vi.stubGlobal('indexedDB', new IDBFactory());
  });
  afterEach(() => vi.unstubAllGlobals());

  it('asks Ollama nothing for connecting, status, remove or cleanup', async () => {
    const server = fakeServer();
    const { answerSongMessage } = await load();
    const port = connect();
    port.send({ type: 'ping' });
    port.send({ type: 'stop' });
    port.send({ type: 'confirm', token: 'x', ...song() });
    expect(await answerSongMessage({ type: SONG_PREP_STATUS_MESSAGE, ...song() }, sender)).toMatchObject({ state: 'none', missing: 4 });
    expect(await answerSongMessage({ type: SONG_PREP_REMOVE_MESSAGE, ...song() }, sender)).toMatchObject({ state: 'none' });
    expect(await answerSongMessage({ type: SONG_PREP_CLEANUP_MESSAGE }, sender)).toBe(true);
    expect(port.posted).toEqual([{ type: 'pong' }]);
    expect(server.paths).toEqual([]);
  });

  it('runs from `start`, asks the page to confirm, and ends', async () => {
    const server = fakeServer();
    await load();
    const port = connect();
    port.send({ type: 'start', mode: 'start', ...song() });
    port.send({ type: 'start', mode: 'start', ...song() });
    const token = await vi.waitFor(() => {
      const message = port.posted.find((m) => m.type === 'confirm');
      expect(message).toBeTruthy();
      return message!.token;
    });
    const other = connect();
    other.send({ type: 'start', mode: 'start', ...song(LINES, 'lrclib:8') });
    await vi.waitFor(() => expect(other.posted).toMatchObject([{ type: 'end', status: { state: 'busy' } }]));
    port.send({ type: 'confirm', token, ...song() });
    await vi.waitFor(() => expect(port.posted.at(-1)).toMatchObject({ type: 'end', status: { state: 'ready' } }));
    expect(server.asked).toEqual(LINES);
    expect(port.posted.filter((m) => m.type === 'end')).toHaveLength(1);
  });

  it('closing the port stops the run', async () => {
    const server = fakeServer();
    server.answer = () => 'hang';
    const { answerSongMessage } = await load();
    const port = connect();
    port.send({ type: 'start', mode: 'start', ...song() });
    await vi.waitFor(() => expect(server.asked).toHaveLength(1));
    port.close();
    await vi.waitFor(async () => expect(await answerSongMessage({ type: SONG_PREP_STATUS_MESSAGE, ...song() }, sender)).toMatchObject({ state: 'cancelled' }));
    expect(server.asked).toHaveLength(1);
  });

  it('refuses a wrong sender and leaves other ports alone', async () => {
    const { answerSongMessage } = await load();
    for (const from of [{ ...sender, id: 'other' }, { ...sender, tab: undefined }, { ...sender, url: 'https://example.com/' }, {}]) {
      const port = connect(SONG_PREP_PORT, from);
      expect(port.port.disconnect).toHaveBeenCalled();
      expect(port.heard()).toBe(0);
      expect(await answerSongMessage({ type: SONG_PREP_STATUS_MESSAGE, ...song() }, from)).toBeNull();
    }
    const database = connect('onigi-reader:db');
    expect(database.port.disconnect).not.toHaveBeenCalled();
    expect(database.heard()).toBe(0);
    expect(answerSongMessage({ type: 'onigi-reader:lrclib' }, sender)).toBeNull();
  });

  it('refuses every malformed payload, and copies only the known fields', () => {
    const good = song();
    const one = good.rows[0];
    const bad: unknown[] = [
      null,
      {},
      { ...good, source: 'youtube:1' },
      { ...good, source: 'lrclib:0' },
      { ...good, source: 'lrclib:9999999999999999' },
      { ...good, source: 7 },
      { ...good, rows: [] },
      { ...good, rows: 'x' },
      { ...good, rows: Array(1001).fill(one) },
      { ...good, rows: [null] },
      { ...good, rows: [{ ...one, text: 'あ'.repeat(501) }] },
      { ...good, rows: [{ ...one, text: 3 }] },
      { ...good, rows: [{ ...one, english: 'a'.repeat(501) }] },
      { ...good, rows: [{ ...one, english: 4 }] },
      { ...good, rows: [{ text: 'あ', alignment: 'own' }] },
      { ...good, rows: [{ ...one, alignment: 'maybe' }] },
      { ...good, rows: Array(401).fill({ ...one, text: 'あ'.repeat(500) }) },
    ];
    for (const data of bad) expect(readSongRequest(data), JSON.stringify(data)?.slice(0, 80)).toBeNull();
    const extra = { ...good, model: 'x', prompt: 'y', rows: [{ ...one, url: 'z' }] };
    expect(readSongRequest(extra)).toEqual({ source: 'lrclib:7', rows: [one] });
    for (const data of [null, { type: 'go' }, { type: 'start', mode: 'all', ...good }, { type: 'confirm', ...good }, { type: 'start', mode: 'start' }]) {
      expect(readPortMessage(data)).toBeNull();
    }
    expect(readPortMessage({ type: 'stop', extra: 1 })).toEqual({ type: 'stop' });
  });
});
