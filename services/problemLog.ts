import { AppState, Platform } from 'react-native';

import type { BindValue, Database, RunResult } from '@/services/db/dbTypes';
import {
  addEntry,
  BEAT_MS,
  clockText,
  closedEntry,
  errorDetail,
  freezeSeconds,
  parseLog,
  parseMarker,
  redact,
  shareText,
  SLOW_MS,
  sqlLabel,
  TRAIL_LENGTH,
  WAITING_MS,
  type Marker,
  type ProblemEntry,
  type ProblemKind,
} from '@/utils/problemLog';

/**
 * The problem log on the phone: freezes, deaths while in use, errors and slow database calls, in two files of its own
 * (not the database, which may be what hangs). Kept on this phone, never in a backup or a sync. Everything here
 * swallows its own errors: the log must never be the problem.
 */

const LOG_FILE = 'problem-log.json';
const MARKER_FILE = 'problem-marker.json';
/** The marker's "last sign of life" is at most this old. */
const MARKER_EVERY_BEATS = 10;
/** New entries past this many in a minute are dropped, so an error in a loop can't keep the phone writing. */
const NEW_PER_MINUTE = 30;

interface Call {
  source: string;
  start: number;
  reported: boolean;
}

let started = false;
/** The app is in front. */
let front = false;
let screen = '/';
let trail: string[] = [];
let entries: ProblemEntry[] | null = null;
/** A repeat was counted and not written yet. */
let unsaved = false;
let since = '';
let lastBeat = 0;
let beats = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let recent: number[] = [];
const calls = new Set<Call>();

/** Required when used, not imported: without the native module (tests) the log simply keeps nothing. */
function fileSystem(): typeof import('expo-file-system') {
  return require('expo-file-system') as typeof import('expo-file-system');
}

function readFile(name: string): string {
  try {
    const { File, Paths } = fileSystem();
    const file = new File(Paths.document, name);
    return file.exists ? file.textSync() : '';
  } catch {
    return '';
  }
}

/** Synchronous: a fatal error ends the app right after. */
function writeFile(name: string, text: string): void {
  try {
    const { File, Paths } = fileSystem();
    const file = new File(Paths.document, name);
    if (!file.exists) file.create();
    file.writeSync(text);
  } catch {
    // Nowhere to put it.
  }
}

function appVersion(): string {
  try {
    const Constants = (require('expo-constants') as typeof import('expo-constants')).default;
    return Constants.expoConfig?.version ?? 'unknown';
  } catch {
    return 'unknown';
  }
}

function loaded(): ProblemEntry[] {
  entries ??= parseLog(readFile(LOG_FILE));
  return entries;
}

function save(): void {
  unsaved = false;
  writeFile(LOG_FILE, JSON.stringify(loaded()));
}

function writeMarker(state: Marker['state'] = front ? 'open' : 'away'): void {
  if (!started) return;
  const marker: Marker = { screen, since, alive: new Date().toISOString(), state, trail, version: appVersion() };
  writeFile(MARKER_FILE, JSON.stringify(marker));
}

/** `urgent`: written whatever the limit (a fatal error has one chance). */
function record(kind: ProblemKind, title: string, detail?: string, urgent = false): void {
  try {
    const entry: ProblemEntry = {
      at: new Date().toISOString(),
      kind,
      title,
      screen,
      detail,
      trail: [...trail],
      version: appVersion(),
    };
    const added = addEntry(loaded(), entry);
    if (added.repeat) {
      // Written later (`beat`, leaving the app, a fatal error).
      entries = added.entries;
      unsaved = true;
      return;
    }
    const now = Date.now();
    recent = recent.filter((at) => now - at < 60_000);
    if (recent.length >= NEW_PER_MINUTE && !urgent) return;
    recent.push(now);
    entries = added.entries;
    save();
  } catch {
    // Dropped.
  }
}

function addToTrail(what: string): void {
  trail = [...trail, `${clockText(new Date())} ${what}`].slice(-TRAIL_LENGTH);
  writeMarker();
}

/** Notes what is happening, for the entry that may follow. A name from the code only, never the learner's content. */
export function trace(what: string): void {
  try {
    addToTrail(redact(what, 80));
  } catch {
    // Dropped.
  }
}

/** The route pattern on screen. */
export function setScreen(route: string): void {
  try {
    if (route === screen) return;
    screen = route;
    addToTrail(route);
  } catch {
    // Dropped.
  }
}

export function logError(error: unknown, fatal = false): void {
  try {
    record('error', 'Error', errorDetail(error), fatal);
    if (!fatal) return;
    if (unsaved) save();
    // The app is about to end: this entry says why, so the next start needn't add "Closed while in use". Should it live
    // on, the next beat marks it open again.
    writeMarker('away');
  } catch {
    // Dropped.
  }
}

function judgeFreeze(now: number): void {
  const seconds = freezeSeconds(lastBeat, now);
  if (seconds === null) return;
  record('froze', `Froze for ${seconds} s`);
  // Calls in flight waited for the thread, not for the database: their time starts again.
  for (const call of calls) call.start = now;
}

function beat(): void {
  try {
    const now = Date.now();
    // Gone from the front, with the event still on its way: this gap proves nothing.
    if (AppState.currentState !== 'background' && AppState.currentState !== 'inactive') {
      judgeFreeze(now);
      for (const call of calls) {
        if (call.reported || now - call.start <= WAITING_MS) continue;
        call.reported = true;
        record('slow', 'Waiting on the database', sqlLabel(call.source));
      }
    }
    lastBeat = now;
    beats += 1;
    if (beats % MARKER_EVERY_BEATS === 0) {
      writeMarker();
      // Counted repeats wait for this: an error in a loop must not rewrite the log every second.
      if (unsaved) save();
    }
  } catch {
    // The next beat tries again.
  }
}

/** The heartbeat runs only in front, so time in the background is never taken for a freeze. */
function startBeat(): void {
  stopBeat();
  lastBeat = Date.now();
  beats = 0;
  timer = setInterval(beat, BEAT_MS);
}

function stopBeat(): void {
  if (timer !== null) clearInterval(timer);
  timer = null;
}

function onAppState(state: string): void {
  try {
    const next = state === 'active';
    if (next === front) return;
    if (next) {
      front = true;
      const now = Date.now();
      since = new Date(now).toISOString();
      for (const call of calls) call.start = now;
      startBeat();
    } else {
      // A block that ended just as the app was left (the learner reaching for the app switcher) still counts.
      judgeFreeze(Date.now());
      front = false;
      stopBeat();
      if (unsaved) save();
    }
    writeMarker();
  } catch {
    // Dropped.
  }
}

interface ErrorUtilsLike {
  getGlobalHandler?: () => ((error: unknown, isFatal?: boolean) => void) | undefined;
  setGlobalHandler?: (handler: (error: unknown, isFatal?: boolean) => void) => void;
}
interface HermesLike {
  enablePromiseRejectionTracker?: (options: {
    allRejections: boolean;
    onUnhandled: (id: number, error: unknown) => void;
    onHandled: () => void;
  }) => void;
}

function hookErrors(dev: boolean): void {
  try {
    const { ErrorUtils: utils, HermesInternal: hermes } = globalThis as { ErrorUtils?: ErrorUtilsLike; HermesInternal?: HermesLike };
    if (utils?.setGlobalHandler) {
      const previous = utils.getGlobalHandler?.();
      utils.setGlobalHandler((error, isFatal) => {
        // Written first: the previous handler ends the app on a fatal one.
        logError(error, isFatal === true);
        previous?.(error, isFatal);
      });
    }
    // In development React Native has its own tracker, which this would replace.
    if (!dev) {
      hermes?.enablePromiseRejectionTracker?.({
        allRejections: true,
        onUnhandled: (_id, error) => logError(error),
        onHandled: () => undefined,
      });
    }
  } catch {
    // Errors go unlogged.
  }
}

/** Once, as early as the root layout allows. `dev`: a JS reload there looks like a death, so none is logged. */
export function initProblemLog({ dev = __DEV__ }: { dev?: boolean } = {}): void {
  if (started) return;
  try {
    const previous = dev ? null : parseMarker(readFile(MARKER_FILE));
    const closed = previous && closedEntry(previous);
    if (closed) {
      entries = addEntry(loaded(), closed).entries;
      save();
    }
    started = true;
    front = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
    since = new Date().toISOString();
    writeMarker();
    AppState.addEventListener('change', onAppState);
    if (front) startBeat();
    hookErrors(dev);
  } catch {
    // No log this run.
  }
}

function finished(call: Call): void {
  calls.delete(call);
  const now = Date.now();
  // Not in front, or the thread itself was held up: the time says nothing about the database.
  if (!front || call.reported || now - call.start <= SLOW_MS || now - lastBeat > SLOW_MS) return;
  record('slow', 'Slow database', sqlLabel(call.source));
}

/** Costs a call one object in a set; the beat looks for calls that haven't come back, so none gets a timer. */
function timed<T>(source: string, run: () => Promise<T>): Promise<T> {
  const call: Call = { source, start: Date.now(), reported: false };
  const result = run();
  calls.add(call);
  return result.then(
    (value) => {
      finished(call);
      return value;
    },
    (error: unknown) => {
      finished(call);
      throw error;
    },
  );
}

/** The same database, with calls that take long noted: the statement only, never its parameters. */
export function watchDatabase(db: Database): Database {
  return {
    getAllAsync: <T>(source: string, ...params: unknown[]) =>
      timed(source, () => db.getAllAsync<T>(source, ...(params as BindValue[]))),
    getFirstAsync: <T>(source: string, ...params: unknown[]) =>
      timed(source, () => db.getFirstAsync<T>(source, ...(params as BindValue[]))),
    runAsync: (source: string, ...params: unknown[]): Promise<RunResult> =>
      timed(source, () => db.runAsync(source, ...(params as BindValue[]))),
    execAsync: (source: string) => timed(source, () => db.execAsync(source)),
  };
}

/** Newest first. */
export function readProblems(): ProblemEntry[] {
  try {
    return [...loaded()];
  } catch {
    return [];
  }
}

export function clearProblems(): void {
  entries = [];
  save();
}

/** Shares the log as a text file. Throws when it can't, so the page can say so. */
export async function shareProblems(): Promise<void> {
  const Sharing = require('expo-sharing') as typeof import('expo-sharing');
  const { File, Paths } = fileSystem();
  const file = new File(Paths.cache, 'kanjiapp-problems.txt');
  file.create({ overwrite: true });
  const device = Platform.OS === 'ios' && Platform.isPad ? 'iPad' : 'iPhone';
  file.writeSync(shareText(loaded(), [`KanjiApp ${appVersion()}`, `iOS ${Platform.Version} · ${device}`]));
  await Sharing.shareAsync(file.uri, { mimeType: 'text/plain', UTI: 'public.plain-text' });
}
