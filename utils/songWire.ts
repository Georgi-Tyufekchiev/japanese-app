import { MAX_HINT_BYTES } from './songHints';

/**
 * What KanjiApp and Onigi Reader say to each other about a song's English over the home link (docs/songs.md 18). The phone
 * always says everything it still wants, and the PC answers with where each stands, then with its file (utils/songHints.ts).
 * Both messages can be said again at any time, so a connection that breaks loses nothing. No lyric, title or translation is
 * in a request: the LRCLIB number, and the hash the PC's own copy of the lyrics must have. Everything received is read here.
 */

/** Said in each side's `SyncCompat.songs`: an older app closes the connection on a message it does not know. */
export const SONG_WIRE = 1;
/** Songs waiting at once. */
export const MAX_ASKED = 20;

export interface SongAsk {
  /** `lrclib:<id>`. */
  source: string;
  /** `songKey` of the phone's lyrics. */
  song: string;
}

/**
 * Why a song waits (`blocked`: the PC tries again by itself) or has ended (`failed`: only the learner asks again).
 * `off`: the reader's AI is off; `ollama`: not running; `setup`: it refuses the extension; `model`: not installed;
 * `offline`: LRCLIB out of reach; `lyrics`: the PC finds no lyrics or other ones; `no-english`: nothing usable came;
 * `stopped`: on the PC; `storage`: the PC could not keep it; `failed`: anything else.
 */
export const SONG_REASONS = ['off', 'ollama', 'setup', 'model', 'offline', 'lyrics', 'no-english', 'stopped', 'storage', 'failed'] as const;
export type SongReason = (typeof SONG_REASONS)[number];

export interface SongProgress extends SongAsk {
  state: 'queued' | 'running' | 'blocked' | 'failed';
  done: number;
  total: number;
  /** With `blocked` and `failed` only. */
  reason: SongReason | null;
}

/** From the phone: every song it wants now, in the order asked. One that is no longer there is not wanted: stop it. */
export type SongsFromPhone = { op: 'want'; songs: SongAsk[] };
/** From the PC: where the wanted songs stand; and a finished one's file, sent until the phone stops wanting it. */
export type SongsFromPc = { op: 'state'; songs: SongProgress[] } | ({ op: 'file'; text: string } & SongAsk);

const SOURCE = /^lrclib:([1-9]\d{0,15})$/;
const KEY = /^[0-9a-f]{64}$/;
const STATES = ['queued', 'running', 'blocked', 'failed'];

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isAsk = (x: unknown): x is Record<string, unknown> & SongAsk =>
  isObject(x) &&
  typeof x.source === 'string' &&
  Number.isSafeInteger(Number(SOURCE.exec(x.source)?.[1] ?? NaN)) &&
  typeof x.song === 'string' &&
  KEY.test(x.song);
const count = (x: unknown): number => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 1000 ? x : 0);

export const sameAsk = (a: SongAsk, b: SongAsk): boolean => a.source === b.source && a.song === b.song;

/** The LRCLIB number of a checked `source`. */
export const lrclibIdOf = (source: string): number => Number(SOURCE.exec(source)?.[1] ?? NaN);

/** The list as far as it can be read: a broken entry is left out, a song twice counts once. */
function readList<T extends SongAsk>(value: unknown, read: (x: Record<string, unknown> & SongAsk) => T | null): T[] | null {
  if (!Array.isArray(value) || value.length > MAX_ASKED) return null;
  const out: T[] = [];
  for (const x of value as unknown[]) {
    const item = isAsk(x) ? read(x) : null;
    if (item && !out.some((o) => sameAsk(o, item))) out.push(item);
  }
  return out;
}

/** What the PC takes from the phone; null for anything else (a later version's message: nothing to do, not an error). */
export function readFromPhone(value: unknown): SongsFromPhone | null {
  if (!isObject(value) || value.op !== 'want') return null;
  const songs = readList(value.songs, ({ source, song }): SongAsk => ({ source, song }));
  return songs && { op: 'want', songs };
}

/** What the phone takes from the PC; null for anything else. The file itself is `readHintFile`'s to check. */
export function readFromPc(value: unknown): SongsFromPc | null {
  if (!isObject(value)) return null;
  if (value.op === 'file') {
    if (!isAsk(value) || typeof value.text !== 'string' || value.text.length > MAX_HINT_BYTES) return null;
    return { op: 'file', source: value.source, song: value.song, text: value.text };
  }
  if (value.op !== 'state') return null;
  const songs = readList(value.songs, (x): SongProgress | null => {
    const state = STATES.find((s) => s === x.state) as SongProgress['state'] | undefined;
    if (!state) return null;
    const total = count(x.total);
    const why = SONG_REASONS.find((r) => r === x.reason) ?? 'failed';
    return { source: x.source, song: x.song, state, done: Math.min(count(x.done), total), total, reason: state === 'blocked' || state === 'failed' ? why : null };
  });
  return songs && { op: 'state', songs };
}
