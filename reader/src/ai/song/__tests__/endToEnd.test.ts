import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AI_SETTINGS_KEY, DEFAULT_AI_SETTINGS } from '../../translate';
import { fakeServer, LINES } from './fakes';

/** The page's side against the real background side: pretend browser messaging, database and Ollama. */

const browserState = vi.hoisted(() => ({
  enabled: true,
  connects: [] as ((port: unknown) => void)[],
  answer: null as null | ((message: unknown, sender: object) => Promise<unknown> | null),
}));
const sender = { id: 'onigi', tab: {}, url: 'https://www.youtube.com/watch?v=x' };

vi.mock('wxt/browser', () => {
  type Listener = (m: unknown) => void;
  const later = (run: () => void) => setTimeout(run, 0);
  return {
    browser: {
      runtime: {
        id: 'onigi',
        onConnect: { addListener: (l: (port: unknown) => void) => browserState.connects.push(l) },
        sendMessage: async (m: unknown) => browserState.answer!(structuredClone(m), sender),
        connect: ({ name }: { name: string }) => {
          const page: Listener[] = [];
          const worker: Listener[] = [];
          const gone: (() => void)[] = [];
          browserState.connects.forEach((l) =>
            l({
              name,
              sender,
              disconnect: () => undefined,
              postMessage: (m: unknown) => later(() => page.forEach((p) => p(structuredClone(m)))),
              onMessage: { addListener: (x: Listener) => worker.push(x) },
              onDisconnect: { addListener: (x: () => void) => gone.push(x) },
            }),
          );
          return {
            postMessage: (m: unknown) => later(() => worker.forEach((w) => w(structuredClone(m)))),
            disconnect: () => later(() => gone.forEach((g) => g())),
            onMessage: { addListener: (x: Listener) => page.push(x) },
            onDisconnect: { addListener: () => undefined },
          };
        },
      },
      storage: { local: { get: async () => ({ [AI_SETTINGS_KEY]: { ...DEFAULT_AI_SETTINGS, enabled: browserState.enabled } }) } },
    },
  };
});

describe('preparing a song, page to store and back', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks nothing on opening, prepares on a click, reads it with Ollama closed, and removes it', async () => {
    const server = fakeServer();
    vi.stubGlobal('indexedDB', new IDBFactory());
    const wiring = await import('../background');
    wiring.watchSongPort();
    browserState.answer = (m, from) => wiring.answerSongMessage(m, from);
    const client = await import('../client');
    const { LyricsPanel } = await import('../../../lyrics/LyricsPanel');
    const { useLyrics } = await import('../../../lyrics/store');
    const { useOverlay } = await import('../../../overlay/store');
    const { songRows } = await import('../usePrepared');

    const lyrics = LINES.map((text, i) => ({ startMs: i * 2000, endMs: i * 2000 + 1000, text }));
    const english = lyrics.map(() => null);
    useLyrics.setState({ song: { title: 't', artist: 'a', source: 'lrclib', lrclibId: 7 }, lines: lyrics, timing: 'Line' });
    useOverlay.setState({ english, englishShown: true, lines: lyrics.map(() => null), status: { kind: 'idle' } });
    const overlayEnglish = useOverlay.getState().english;
    const render = () => {
      for (const store of [useLyrics, useOverlay, client.usePrepared]) Object.assign(store.getInitialState(), store.getState());
      return renderToStaticMarkup(createElement(LyricsPanel));
    };
    const open = async () => {
      const lines = [...lyrics];
      useLyrics.setState({ lines });
      client.openSong(lines, { source: 'lrclib:7', lyrics: lines, rows: songRows(lines, english, []), key: 'k' });
      await vi.waitFor(() => expect(client.usePrepared.getState().status).toBeTruthy());
      return client.usePrepared.getState().status!;
    };

    expect(await open()).toMatchObject({ state: 'none', missing: 4 });
    expect(server.paths).toEqual([]);
    const before = render();

    client.startPreparation('start', Symbol('panel'));
    await vi.waitFor(() => expect(client.usePrepared.getState().status?.state).toBe('ready'));
    expect(render()).toContain('A blue bird flies.');

    server.answer = () => 'offline';
    const calls = server.paths.length;
    expect(await open()).toMatchObject({ state: 'ready' });
    expect(render()).toContain('A blue bird flies.');
    expect(server.paths).toHaveLength(calls);

    browserState.enabled = false;
    expect(await open()).toMatchObject({ state: 'off', done: 4, rows: [] });
    expect(render()).not.toContain('A blue bird flies.');

    browserState.enabled = true;
    await open();
    await client.removePrepared();
    expect(client.usePrepared.getState().status).toMatchObject({ state: 'none', rows: [] });
    expect(render()).toBe(before);
    expect(useOverlay.getState().english).toBe(overlayEnglish);
    expect(overlayEnglish).toEqual([null, null, null, null]);
  });
});
