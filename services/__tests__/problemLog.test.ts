import { AppState } from 'react-native';

import type { Database } from '@/services/db/dbTypes';

/** The phone's documents folder, in memory. */
const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => ({
  Paths: { document: 'doc', cache: 'cache' },
  File: class {
    uri: string;
    constructor(folder: string, name: string) {
      this.uri = `${folder}/${name}`;
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    create() {
      mockFiles.set(this.uri, '');
    }
    textSync() {
      return mockFiles.get(this.uri) ?? '';
    }
    writeSync(text: string) {
      mockFiles.set(this.uri, text);
    }
  },
}));

type Log = typeof import('@/services/problemLog');

let log: Log;
let appState: (state: string) => void;
let previousHandler: jest.Mock;
let handler: (error: unknown, fatal?: boolean) => void;
const originalUtils = (globalThis as { ErrorUtils?: unknown }).ErrorUtils;

/** A new run of the app, over the same files. */
function launch(): Log {
  jest.clearAllTimers();
  jest.resetModules();
  const { AppState: state } = require('react-native') as typeof import('react-native');
  Object.defineProperty(state, 'currentState', { value: 'active', writable: true, configurable: true });
  jest.spyOn(state, 'addEventListener').mockImplementation((_, listener) => {
    appState = (next) => {
      (state as { currentState: string }).currentState = next;
      (listener as (s: string) => void)(next);
    };
    return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
  });
  log = require('@/services/problemLog') as Log;
  log.initProblemLog({ dev: false });
  return log;
}

const titles = () => log.readProblems().map((e) => e.title);
/** The thread is held for `ms`: the clock moves, no timer runs. */
const block = (ms: number) => jest.setSystemTime(Date.now() + ms);
const marker = () => JSON.parse(mockFiles.get('doc/problem-marker.json') ?? '{}') as { state: string; screen: string };

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-25T18:00:00Z') });
  mockFiles.clear();
  previousHandler = jest.fn();
  (globalThis as { ErrorUtils?: unknown }).ErrorUtils = {
    getGlobalHandler: () => previousHandler,
    setGlobalHandler: (next: typeof handler) => {
      handler = next;
    },
  };
  launch();
});
afterAll(() => {
  jest.useRealTimers();
  (globalThis as { ErrorUtils?: unknown }).ErrorUtils = originalUtils;
});

test('a blocked thread is logged once, with the screen and what came before', () => {
  log.setScreen('/reels');
  log.trace('sync started');
  jest.advanceTimersByTime(3000);
  expect(titles()).toEqual([]);
  block(4000);
  jest.advanceTimersByTime(3000);
  expect(titles()).toEqual(['Froze for 4 s']);
  expect(log.readProblems()[0]).toMatchObject({ screen: '/reels' });
  expect(log.readProblems()[0].trail?.at(-1)).toContain('sync started');
});

test('time in the background is no freeze, whichever comes first on the way back', () => {
  appState('inactive');
  appState('background');
  block(60_000);
  jest.advanceTimersByTime(5000);
  appState('active');
  jest.advanceTimersByTime(5000);
  expect(titles()).toEqual([]);
});

test('killed while in front: the next start says so', () => {
  log.setScreen('/gaps');
  launch();
  expect(titles()).toEqual(['Closed while in use']);
  expect(log.readProblems()[0].screen).toBe('/gaps');
});

test('ended in the background, or from the app switcher: nothing', () => {
  appState('inactive');
  expect(marker().state).toBe('away');
  // A trace while away leaves it away.
  log.trace('widgets refresh');
  expect(marker().state).toBe('away');
  launch();
  expect(titles()).toEqual([]);
});

test('a fatal error is on disk before the app’s own handler runs, and is the only entry', () => {
  previousHandler.mockImplementation(() => expect(mockFiles.get('doc/problem-log.json')).toContain('boom'));
  handler(new Error('boom'), true);
  expect(previousHandler).toHaveBeenCalled();
  launch();
  expect(titles()).toEqual(['Error']);
});

test('a repeated error is one entry with a count', () => {
  for (let n = 0; n < 500; n += 1) log.logError(new Error('again'));
  jest.advanceTimersByTime(10_000);
  launch();
  expect(log.readProblems().filter((e) => e.kind === 'error')).toEqual([expect.objectContaining({ count: 500 })]);
});

test('a flood of different errors stops being written', () => {
  for (let n = 0; n < 200; n += 1) log.logError(new Error(`number ${n}`));
  expect(log.readProblems()).toHaveLength(30);
  handler(new Error('the last'), true);
  expect(log.readProblems()[0].detail).toContain('the last');
});

test('no key or Japanese reaches the file', () => {
  const key = ['sk', 'ant', 'abcdefgh12345678'].join('-');
  log.logError(new Error(`bad key ${key} for 猫が寝ている`));
  const file = mockFiles.get('doc/problem-log.json') ?? '';
  expect(file).toContain('bad key [key] for …');
  expect(file).not.toContain('abcdefgh');
});

test('a slow call and one that never returns are noted by their statement, never their values', async () => {
  let finish: () => void = () => undefined;
  const db = log.watchDatabase({
    getAllAsync: (() => new Promise<never[]>((resolve) => (finish = () => resolve([])))) as Database['getAllAsync'],
    runAsync: (() => new Promise(() => undefined)) as Database['runAsync'],
  } as unknown as Database);
  const slow = db.getAllAsync('SELECT * FROM words WHERE id = ?', 'secret');
  jest.advanceTimersByTime(4000);
  finish();
  await slow;
  void db.runAsync('UPDATE words SET a = ?', 'secret');
  jest.advanceTimersByTime(30_000);
  expect(titles()).toEqual(['Waiting on the database', 'Slow database']);
  expect(log.readProblems()[1].detail).toBe('SELECT * FROM words WHERE id = ?');
  expect(mockFiles.get('doc/problem-log.json')).not.toContain('secret');
});

test('a call that sat through the background is not slow', async () => {
  let finish: () => void = () => undefined;
  const db = log.watchDatabase({
    execAsync: () => new Promise<void>((resolve) => (finish = resolve)),
  } as unknown as Database);
  const call = db.execAsync('SELECT 1');
  appState('background');
  block(60_000);
  appState('active');
  finish();
  await call;
  expect(titles()).toEqual([]);
});

test('a broken log file reads as empty, and Clear empties it', () => {
  mockFiles.set('doc/problem-log.json', '[{"at":');
  mockFiles.set('doc/problem-marker.json', '{');
  launch();
  expect(log.readProblems()).toEqual([]);
  log.logError(new Error('after'));
  log.clearProblems();
  expect(mockFiles.get('doc/problem-log.json')).toBe('[]');
});
