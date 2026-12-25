import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { hintsFit, readHintFile, songKey } from '@/utils/songHints';
import { rawSongLines } from '@/utils/songLines';
import type { SongsFromPc } from '@/utils/songWire';

import { SONG_PHONE_KEY, SONG_PHONE_STOP_MESSAGE } from '../../../link/phoneSong';
import { AI_SETTINGS_KEY, DEFAULT_AI_SETTINGS } from '../../translate';
import { SONG_PHONE_PORT, type PhoneRunReply, type PhoneRunResult } from '../phoneMessages';
import { createPhoneQueue } from '../phoneQueue';
import { ENGLISH, fakeServer, LINES, type Server } from './fakes';

/**
 * A song asked for on the phone, with a pretend browser, LRCLIB and Ollama: the real job and the real Ollama client, so
 * what frees the model is what ships. Lines are made up.
 */
type Listener = (value: unknown) => void;
const connects: ((port: unknown) => void)[] = [];
let stored: Record<string, unknown> = {};
let enabled = true;
vi.mock('wxt/browser', () => ({
  browser: {
    runtime: { id: 'onigi', getURL: (path: string) => `chrome-extension://onigi${path}`, onConnect: { addListener: (l: (port: unknown) => void) => connects.push(l) } },
    storage: {
      local: {
        get: async (key: string) => (key === AI_SETTINGS_KEY ? { [key]: { ...DEFAULT_AI_SETTINGS, enabled } } : { [key]: stored[key] }),
        set: async (values: Record<string, unknown>) => void Object.assign(stored, values),
        remove: async (key: string) => void delete stored[key],
      },
    },
  },
}));

const offscreen = { id: 'onigi', url: 'chrome-extension://onigi/offscreen.html' };
const study = { id: 'onigi', url: 'chrome-extension://onigi/study.html#data', tab: {} };

const synced = LINES.map((line, i) => `[00:0${i + 1}.00]${line}`).join('\n');
const SOURCE = 'lrclib:7';
const asked = { source: SOURCE, song: songKey(SOURCE, rawSongLines(synced).texts) };

let server: Server;
let lrclib: { status: number; body: unknown } | 'offline';
let fetched: string[];

/** LRCLIB in front of the pretend Ollama. */
function world() {
  server = fakeServer();
  const ollama = globalThis.fetch;
  lrclib = { status: 200, body: { syncedLyrics: synced, plainLyrics: LINES.join('\n') } };
  fetched = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      if (!url.startsWith('https://lrclib.net')) return ollama(url, init);
      fetched.push(url);
      if (lrclib === 'offline') throw new TypeError('failed to fetch');
      return new Response(JSON.stringify(lrclib.body), { status: lrclib.status });
    }),
  );
}

/** Both ends of one port, delivered a turn later as Chrome does. */
function pair(name = SONG_PHONE_PORT, sender: object = offscreen) {
  const toBackground: Listener[] = [];
  const toPage: Listener[] = [];
  const backgroundClosers: (() => void)[] = [];
  const replies: PhoneRunReply[] = [];
  let open = true;
  const background = {
    name,
    sender,
    disconnect: vi.fn(),
    postMessage: (m: PhoneRunReply) => {
      replies.push(m);
      queueMicrotask(() => open && toPage.forEach((l) => l(m)));
    },
    onMessage: { addListener: (l: Listener) => toBackground.push(l) },
    onDisconnect: { addListener: (l: () => void) => backgroundClosers.push(l) },
  };
  const page = {
    postMessage: (m: unknown) => queueMicrotask(() => open && toBackground.forEach((l) => l(m))),
    disconnect: () => {
      if (!open) return;
      open = false;
      backgroundClosers.forEach((l) => l());
    },
    onMessage: { addListener: (l: Listener) => toPage.push(l) },
    onDisconnect: { addListener: () => undefined },
  };
  connects.forEach((l) => l(background));
  const result = () =>
    vi.waitFor(() => {
      const end = replies.find((r) => r.type === 'end');
      expect(end).toBeTruthy();
      return (end as { result: PhoneRunResult }).result;
    });
  return { background, page, replies, result, heard: () => toBackground.length };
}

async function load() {
  const port = await import('../phonePort');
  port.watchPhoneSongPort();
  return port;
}

function start(ask = asked) {
  const port = pair();
  port.page.postMessage({ type: 'start', ...ask });
  return port;
}

/** The unload requests that went to Ollama. */
const unloads = () => vi.mocked(fetch).mock.calls.filter(([url, init]) => String(url).endsWith('/api/generate') && JSON.parse(init!.body as string).keep_alive === 0).length;
const chats = () => server.asked.length;
const freed = async () => {
  await vi.advanceTimersByTimeAsync(5000);
  return unloads();
};

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  connects.length = 0;
  stored = {};
  enabled = true;
  vi.stubGlobal('indexedDB', new IDBFactory());
  world();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the background side of a phone song', () => {
  it('hears only our offscreen document, and does nothing until `start`', async () => {
    await load();
    for (const sender of [study, { ...offscreen, id: 'other' }, { id: 'onigi', url: 'https://www.youtube.com/watch', tab: {} }]) {
      const port = pair(SONG_PHONE_PORT, sender);
      expect(port.background.disconnect).toHaveBeenCalled();
      expect(port.heard()).toBe(0);
    }
    const port = pair();
    port.page.postMessage({ type: 'ping' });
    port.page.postMessage({ type: 'stop' });
    port.page.postMessage({ type: 'start', source: 'lrclib:7', song: 'short' });
    await vi.waitFor(() => expect(port.replies).toEqual([{ type: 'pong' }]));
    expect(server.paths).toEqual([]);
    expect(fetched).toEqual([]);
  });

  it('asks nobody anything while the AI is off', async () => {
    await load();
    enabled = false;
    expect(await start().result()).toEqual({ kind: 'blocked', reason: 'off' });
    expect(fetched).toEqual([]);
    expect(server.paths).toEqual([]);
  });

  it('translates, gives a file the phone can read, clears its line and frees the model', async () => {
    stored[SONG_PHONE_KEY] = { done: 3, total: 9 };
    await load();
    // A line left by a killed script goes at start.
    await vi.waitFor(() => expect(stored).toEqual({}));
    server.answer = () => 'hang';
    const port = start();
    await vi.waitFor(() => expect(chats()).toBe(1));
    expect(stored[SONG_PHONE_KEY]).toEqual({ done: 0, total: 4 });
    expect(fetched).toEqual(['https://lrclib.net/api/get/7']);
    server.answer = (line) => ENGLISH[line];
    server.release(ENGLISH[LINES[0]]);
    const result = await port.result();
    expect(result.kind).toBe('file');
    expect(port.replies).toContainEqual({ type: 'progress', done: 4, total: 4 });
    const file = readHintFile((result as { text: string }).text);
    expect(hintsFit(file, rawSongLines(synced).texts)).toBe(true);
    expect(file.pack.rows).toHaveLength(4);
    expect(stored).toEqual({});
    port.page.disconnect();
    expect(await freed()).toBe(1);

    // Made already: no chat call, so nothing to free.
    const calls = server.paths.length;
    const again = start();
    expect((await again.result()).kind).toBe('file');
    expect(server.paths).toHaveLength(calls);
    expect(await freed()).toBe(1);
  });

  it('takes the plain lyrics when they are the ones the phone has', async () => {
    await load();
    const plain = LINES.slice(0, 2).join('\n');
    lrclib = { status: 200, body: { syncedLyrics: synced, plainLyrics: plain } };
    expect((await start({ source: SOURCE, song: songKey(SOURCE, rawSongLines(plain).texts) }).result()).kind).toBe('file');
    expect(server.asked).toEqual(LINES.slice(0, 2));
  });

  it('stops on other lyrics, and waits when LRCLIB cannot be asked', async () => {
    await load();
    const answers: [typeof lrclib, PhoneRunResult][] = [
      [{ status: 200, body: { syncedLyrics: '[00:01.00]別の歌詞だよ' } }, { kind: 'failed', reason: 'lyrics' }],
      [{ status: 404, body: {} }, { kind: 'failed', reason: 'lyrics' }],
      [{ status: 429, body: {} }, { kind: 'blocked', reason: 'offline' }],
      [{ status: 503, body: {} }, { kind: 'blocked', reason: 'offline' }],
      ['offline', { kind: 'blocked', reason: 'offline' }],
    ];
    for (const [answer, result] of answers) {
      lrclib = answer;
      expect(await start().result()).toEqual(result);
    }
    expect(server.paths).toEqual([]);
  });

  it('says why Ollama gave nothing, and frees what it loaded', async () => {
    await load();
    server.installed = false;
    expect(await start().result()).toEqual({ kind: 'blocked', reason: 'model' });
    server.installed = true;
    server.answer = () => ({ status: 403 });
    expect(await start().result()).toEqual({ kind: 'blocked', reason: 'setup' });
    expect(await freed()).toBe(1);
    server.answer = () => 'offline';
    expect(await start().result()).toEqual({ kind: 'blocked', reason: 'ollama' });
    expect(await freed()).toBe(2);
    server.answer = () => ({ content: 'not json' });
    expect(await start().result()).toEqual({ kind: 'failed', reason: 'no-english' });
    expect(await freed()).toBe(3);
    expect(stored).toEqual({});
  });

  it('sends a song with only some lines made', async () => {
    await load();
    server.answer = (line) => (line === LINES[1] ? { content: 'not json' } : ENGLISH[line]);
    const result = await start().result();
    expect(result.kind).toBe('file');
    expect(readHintFile((result as { text: string }).text).pack.rows.map((r) => r.index)).toEqual([0, 2, 3]);
    expect(await freed()).toBe(1);
  });

  it('a song with nothing left to try is sent again without Ollama; a failed line is asked again', async () => {
    await load();
    const lines = ['ここにはありません', LINES[1]].join('\n');
    lrclib = { status: 200, body: { plainLyrics: lines } };
    const ask = { source: SOURCE, song: songKey(SOURCE, rawSongLines(lines).texts) };
    // The opposite of the line: judged, not a failure, and never asked again.
    server.answer = (line) => ENGLISH[line] ?? 'It is here.';
    const first = await start(ask).result();
    expect(readHintFile((first as { text: string }).text).pack.rows.map((r) => r.index)).toEqual([1]);
    const calls = server.paths.length;
    expect(await start(ask).result()).toEqual(first);
    expect(server.paths).toHaveLength(calls);

    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.resetModules();
    connects.length = 0;
    world();
    await load();
    server.answer = (line) => (line === LINES[1] ? { content: 'not json' } : ENGLISH[line]);
    await start().result();
    server.answer = (line) => ENGLISH[line];
    const again = await start().result();
    expect(readHintFile((again as { text: string }).text).pack.rows).toHaveLength(4);
  });

  it('waits its turn while another song is being prepared', async () => {
    await load();
    const { jobs } = await import('../background');
    server.answer = () => 'hang';
    const other = jobs().run({ source: 'lrclib:8', rows: [{ text: LINES[0], english: null, alignment: 'own' }] }, 'start', { status: () => undefined, confirm: () => undefined })!;
    expect(await start().result()).toEqual({ kind: 'blocked', reason: 'queued' });
    other.stop();
    await other.done;
  });

  it('ends on the learner’s Stop from Study only, and frees the model', async () => {
    const { answerPhoneSongStop } = await load();
    server.answer = () => 'hang';
    const port = start();
    await vi.waitFor(() => expect(chats()).toBe(1));
    expect(await answerPhoneSongStop({ type: SONG_PHONE_STOP_MESSAGE }, { id: 'onigi', url: 'https://www.youtube.com/' })).toBe(false);
    expect(answerPhoneSongStop({ type: 'other' }, study)).toBeNull();
    expect(stored[SONG_PHONE_KEY]).toBeTruthy();
    expect(await answerPhoneSongStop({ type: SONG_PHONE_STOP_MESSAGE }, study)).toBe(true);
    expect(await port.result()).toEqual({ kind: 'failed', reason: 'stopped' });
    expect(stored).toEqual({});
    expect(await freed()).toBe(1);
  });

  it('stops the run and frees the model when its port closes', async () => {
    await load();
    server.answer = () => 'hang';
    const port = start();
    await vi.waitFor(() => expect(chats()).toBe(1));
    port.page.disconnect();
    await vi.waitFor(() => expect(stored).toEqual({}));
    expect(await freed()).toBe(1);
    expect(chats()).toBe(1);
  });
});

describe('from the phone’s want to its file', () => {
  it('goes through the queue, the port and the job', async () => {
    await load();
    const sent: SongsFromPc[] = [];
    const queue = createPhoneQueue({ connect: () => pair().page });
    queue.open((m) => sent.push(m));
    queue.message({ op: 'want', songs: [asked] });
    const file = await vi.waitFor(() => {
      const found = sent.find((m) => m.op === 'file');
      expect(found).toBeTruthy();
      return found as Extract<SongsFromPc, { op: 'file' }>;
    });
    expect(file).toMatchObject(asked);
    const read = readHintFile(file.text);
    expect(hintsFit(read, rawSongLines(synced).texts)).toBe(true);
    expect(read.pack.rows.map((r) => r.english)).toEqual(LINES.map((l) => ENGLISH[l]));
    expect(queue.busy()).toBe(false);
    queue.message({ op: 'want', songs: [] });
    expect(await freed()).toBe(1);
  });
});
