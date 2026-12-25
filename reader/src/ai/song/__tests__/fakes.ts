import { IDBFactory } from 'fake-indexeddb';
import { vi } from 'vitest';

import { createOllama } from '../../ollama';
import { DEFAULT_AI_SETTINGS, type AiSettings } from '../../translate';
import { createSongJobs, type SongJobDeps, type SongPage } from '../job';
import type { SongPrepMode, SongPrepStatus, SongRequest } from '../messages';
import type { SongRow } from '../plan';
import { createSongStore } from '../store';

/** A pretend Ollama behind `fetch`, a fresh database, and a page that answers the confirm. Lines are made up. */

export const DIGEST = 'a'.repeat(64);

export const LINES = ['青い鳥が空を飛ぶ', '白い雲を見ていた', '赤い靴で歩こう', '夜の海はしずかだ'];
export const ENGLISH: Record<string, string> = {
  青い鳥が空を飛ぶ: 'A blue bird flies.',
  白い雲を見ていた: 'I was watching white clouds.',
  赤い靴で歩こう: 'Let us walk in red shoes.',
  夜の海はしずかだ: 'The night sea is calm.',
};

export const row = (text: string, english: string | null = null, alignment: SongRow['alignment'] = 'own'): SongRow => ({ text, english, alignment });
export const song = (texts: readonly string[] = LINES, source = 'lrclib:7'): SongRequest => ({ source, rows: texts.map((t) => row(t)) });

/** What a chat call gets: an English line, a raw content string, an HTTP status, a lost connection, or no answer yet. */
export type Answer = string | { content: string } | { status: number } | 'offline' | 'hang';

export interface Server {
  /** The target of every chat call, in order. */
  asked: string[];
  paths: string[];
  digest: string;
  installed: boolean;
  answer: (target: string) => Answer;
  /** Answers the calls left hanging, abort or not. */
  release: (english: string) => void;
}

export function fakeServer(): Server {
  const held: ((english: string) => void)[] = [];
  const server: Server = {
    asked: [],
    paths: [],
    digest: DIGEST,
    installed: true,
    answer: (target) => ENGLISH[target] ?? 'Something made up.',
    release: (english) => held.splice(0).forEach((go) => go(english)),
  };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const chat = (content: string) => json({ done: true, done_reason: 'stop', message: { content } });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const path = url.replace('http://127.0.0.1:11434', '');
      server.paths.push(path);
      if (path === '/api/tags') return json({ models: server.installed ? [{ name: DEFAULT_AI_SETTINGS.model, digest: server.digest }] : [] });
      if (path === '/api/show') return json({ template: '{{ .Prompt }}', parameters: 'stop x' });
      if (path === '/api/version') return json({ version: '0.40.25' });
      if (path === '/api/generate') return json({});
      const { target } = JSON.parse(JSON.parse(init.body as string).messages[1].content) as { target: string };
      server.asked.push(target);
      const answer = server.answer(target);
      if (answer === 'offline') throw new TypeError('failed to fetch');
      if (answer === 'hang') {
        return new Promise<Response>((resolve, reject) => {
          held.push((english) => resolve(chat(JSON.stringify({ translation: english }))));
          init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        });
      }
      if (typeof answer === 'string') return chat(JSON.stringify({ translation: answer }));
      return 'status' in answer ? json({}, answer.status) : chat(answer.content);
    }),
  );
  return server;
}

export function world(factory = new IDBFactory()) {
  const server = fakeServer();
  const settings: AiSettings = { ...DEFAULT_AI_SETTINGS, enabled: true };
  const store = createSongStore(factory);
  const ollama = createOllama(100);
  let token = 0;
  const boot = (deps: Partial<SongJobDeps> = {}) =>
    createSongJobs({
      store,
      ollama,
      loadSettings: async () => ({ ...settings }),
      now: () => 1000,
      uuid: () => `t${++token}-${Math.random()}`,
      confirmMs: 200,
      ...deps,
    });
  return { factory, server, settings, store, ollama, boot, jobs: boot() };
}

export type Jobs = ReturnType<typeof createSongJobs>;

/** Starts a run whose page answers the confirm with `confirm` (by default the rows it asked with). */
export function start(jobs: Jobs, request: SongRequest, mode: SongPrepMode = 'start', confirm: () => SongRequest | null = () => request) {
  const seen: SongPrepStatus[] = [];
  const page: SongPage = {
    status: (s) => seen.push(s),
    confirm: (token) => {
      const again = confirm();
      if (again) setTimeout(() => run!.confirm(token, again), 0);
    },
  };
  const run = jobs.run(request, mode, page);
  return { run: run!, seen, busy: run === null };
}

export const prepare = (jobs: Jobs, request: SongRequest, mode: SongPrepMode = 'start') => start(jobs, request, mode).run.done;

/** Every record of every store, as text. */
export async function dump(factory: IDBFactory): Promise<string> {
  const db = await new Promise<IDBDatabase>((resolve) => {
    const open = factory.open('onigi-reader-song-prep');
    open.onsuccess = () => resolve(open.result);
  });
  const records = await Promise.all(
    [...db.objectStoreNames].map(
      (name) =>
        new Promise((resolve) => {
          const all = db.transaction(name).objectStore(name).getAll();
          all.onsuccess = () => resolve({ name, records: all.result });
        }),
    ),
  );
  db.close();
  return JSON.stringify(records);
}

/** Writes a record straight into the database, as an earlier version of the reader would have left it. */
export async function put(factory: IDBFactory, name: string, record: Record<string, unknown>): Promise<void> {
  const db = await new Promise<IDBDatabase>((resolve) => {
    const open = factory.open('onigi-reader-song-prep');
    open.onsuccess = () => resolve(open.result);
  });
  await new Promise<void>((resolve) => {
    const tx = db.transaction(name, 'readwrite');
    tx.objectStore(name).put(record);
    tx.oncomplete = () => resolve();
  });
  db.close();
}

export const records = async (factory: IDBFactory, name: string): Promise<Record<string, unknown>[]> =>
  (JSON.parse(await dump(factory)) as { name: string; records: Record<string, unknown>[] }[]).find((s) => s.name === name)!.records;
