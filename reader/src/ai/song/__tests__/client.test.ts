import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AI_SETTINGS_KEY, DEFAULT_AI_SETTINGS } from '../../translate';
import type { SongInput } from '../client';
import { SONG_PREP_PORT, SONG_PREP_REMOVE_MESSAGE, SONG_PREP_STATUS_MESSAGE, type SongPrepStatus } from '../messages';

/** The page's side against a pretend port and pretend messaging. Lines are made up. */

interface FakePort {
  name: string;
  posted: { type: string; [k: string]: unknown }[];
  closed: boolean;
  say: (message: unknown) => void;
  drop: () => void;
  postMessage: (m: FakePort['posted'][number]) => void;
  disconnect: () => void;
  onMessage: { addListener: (l: (m: unknown) => void) => void };
  onDisconnect: { addListener: (l: () => void) => void };
}

const ports: FakePort[] = [];
const sendMessage = vi.fn<(m: { type: string; rows: unknown }) => Promise<SongPrepStatus | null>>();

vi.mock('wxt/browser', () => ({
  browser: {
    runtime: {
      connect: ({ name }: { name: string }) => {
        const heard: ((m: unknown) => void)[] = [];
        const dropped: (() => void)[] = [];
        const port: FakePort = {
          name,
          posted: [],
          closed: false,
          say: (m) => heard.forEach((l) => l(m)),
          drop: () => dropped.forEach((l) => l()),
          postMessage: (m) => port.posted.push(m),
          disconnect: () => (port.closed = true),
          onMessage: { addListener: (l) => heard.push(l) },
          onDisconnect: { addListener: (l) => dropped.push(l) },
        };
        ports.push(port);
        return port;
      },
      sendMessage: (m: { type: string; rows: unknown }) => sendMessage(m),
    },
    storage: { local: { get: async () => ({ [AI_SETTINGS_KEY]: { ...DEFAULT_AI_SETTINGS, enabled: true } }) } },
  },
}));

const status = (over: Partial<SongPrepStatus> = {}): SongPrepStatus => ({
  state: 'none',
  reason: null,
  missing: 2,
  covered: 0,
  done: 0,
  failed: 0,
  unresolved: 0,
  model: null,
  rows: [],
  ...over,
});

const input = (english: string | null = null, lyrics: SongInput['lyrics'] = [{ startMs: 0, endMs: 1, text: '青い鳥' }]): SongInput => ({
  source: 'lrclib:7',
  lyrics,
  rows: [{ text: '青い鳥', english, alignment: 'own' }],
  key: JSON.stringify(english),
});

async function load() {
  return import('../client');
}
const settle = () => vi.advanceTimersByTimeAsync(0);
const me = Symbol('me');

describe('the song preparation’s page side', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    ports.length = 0;
    sendMessage.mockReset().mockImplementation(async () => status());
  });
  afterEach(() => vi.useRealTimers());

  it('opening a song asks once and opens no port', async () => {
    const c = await load();
    const one = input();
    c.openSong(one.lyrics, one);
    c.openSong(one.lyrics, { ...one });
    await settle();
    expect(sendMessage.mock.calls.map(([m]) => m.type)).toEqual([SONG_PREP_STATUS_MESSAGE]);
    expect(ports).toHaveLength(0);
    expect(c.usePrepared.getState().status?.state).toBe('none');
    await vi.advanceTimersByTimeAsync(120_000);
    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it('start opens one port, a double click too', async () => {
    const c = await load();
    const one = input();
    c.openSong(one.lyrics, one);
    await settle();
    c.startPreparation('start', me);
    c.startPreparation('start', me);
    expect(ports).toHaveLength(1);
    expect(ports[0].name).toBe(SONG_PREP_PORT);
    expect(ports[0].posted).toEqual([{ type: 'start', mode: 'start', source: 'lrclib:7', rows: one.rows }]);
    expect(c.usePrepared.getState()).toMatchObject({ running: true, status: { state: 'running' } });
  });

  it('answers a confirm with the current rows, and ends with the run’s status', async () => {
    const c = await load();
    const one = input();
    c.openSong(one.lyrics, one);
    await settle();
    c.startPreparation('start', me);
    const rows = [{ text: '青い鳥', english: null, alignment: 'uncertain' as const }];
    c.usePrepared.setState({ input: { ...one, rows } });
    ports[0].say({ type: 'confirm', token: 't' });
    expect(ports[0].posted.at(-1)).toEqual({ type: 'confirm', token: 't', source: 'lrclib:7', rows });
    ports[0].say({ type: 'end', status: status({ state: 'ready', done: 2 }) });
    expect(ports[0].closed).toBe(true);
    expect(c.usePrepared.getState()).toMatchObject({ running: false, status: { state: 'ready' } });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(ports[0].posted.filter((m) => m.type === 'ping')).toHaveLength(0);
  });

  it('Stop asks the run to stop and keeps the port for its answer', async () => {
    const c = await load();
    const one = input();
    c.openSong(one.lyrics, one);
    await settle();
    c.startPreparation('start', me);
    c.stopPreparation();
    expect(ports[0].posted.at(-1)).toEqual({ type: 'stop' });
    expect(ports[0].closed).toBe(false);
  });

  it('another song or other English stops the run and asks once', async () => {
    const c = await load();
    const one = input();
    c.openSong(one.lyrics, one);
    await settle();
    c.startPreparation('start', me);
    // The slot may not be free yet: our own stopped run is not "another tab".
    sendMessage.mockImplementation(async () => status({ state: 'running' }));
    c.openSong(one.lyrics, input('A blue bird.', one.lyrics));
    await settle();
    expect(ports[0].closed).toBe(true);
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(c.usePrepared.getState()).toMatchObject({ running: false, status: { state: 'cancelled' } });
    c.startPreparation('resume', me);
    const next = input();
    c.openSong(next.lyrics, next);
    expect(ports[1].closed).toBe(true);
  });

  it('only the panel that started the run stops it when it closes', async () => {
    const c = await load();
    const one = input();
    c.openSong(one.lyrics, one);
    await settle();
    c.startPreparation('start', me);
    c.leavePreparation(Symbol('other'));
    expect(ports[0].closed).toBe(false);
    c.leavePreparation(me);
    expect(ports[0].closed).toBe(true);
    expect(c.usePrepared.getState().status?.state).toBe('cancelled');
  });

  it('drops a status that answers for an earlier song', async () => {
    const c = await load();
    let late: (s: SongPrepStatus) => void = () => undefined;
    sendMessage.mockImplementationOnce(() => new Promise((resolve) => (late = resolve)));
    const one = input();
    const two = input();
    c.openSong(one.lyrics, one);
    await settle();
    c.openSong(two.lyrics, two);
    await settle();
    late(status({ state: 'ready' }));
    await settle();
    expect(c.usePrepared.getState().status?.state).toBe('none');
  });

  it('pings, and calls a silent run interrupted after 45 s', async () => {
    const c = await load();
    const one = input();
    c.openSong(one.lyrics, one);
    await settle();
    c.startPreparation('start', me);
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(20_000);
      ports[0].say({ type: 'pong' });
    }
    expect(c.usePrepared.getState().status?.state).toBe('running');
    expect(ports[0].posted.filter((m) => m.type === 'ping')).toHaveLength(4);
    await vi.advanceTimersByTimeAsync(50_000);
    expect(ports[0].closed).toBe(true);
    expect(c.usePrepared.getState()).toMatchObject({ running: false, status: { state: 'interrupted' } });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a port the background drops is interrupted', async () => {
    const c = await load();
    const one = input();
    c.openSong(one.lyrics, one);
    await settle();
    c.startPreparation('start', me);
    ports[0].drop();
    expect(c.usePrepared.getState()).toMatchObject({ running: false, status: { state: 'interrupted' } });
  });

  it('the AI turned off ends the run and takes the rows away', async () => {
    const c = await load();
    const one = input();
    c.openSong(one.lyrics, one);
    await settle();
    c.startPreparation('start', me);
    sendMessage.mockImplementation(async () => status({ state: 'off' }));
    await c.refreshPreparation();
    expect(ports[0].closed).toBe(true);
    expect(c.usePrepared.getState().status).toMatchObject({ state: 'off', rows: [] });
  });

  it('remove stops the run first, then shows what is left', async () => {
    const c = await load();
    const one = input();
    c.openSong(one.lyrics, one);
    await settle();
    c.startPreparation('start', me);
    await c.removePrepared();
    expect(ports[0].closed).toBe(true);
    expect(sendMessage.mock.calls.at(-1)![0].type).toBe(SONG_PREP_REMOVE_MESSAGE);
    expect(c.usePrepared.getState().status?.state).toBe('none');
  });
});
