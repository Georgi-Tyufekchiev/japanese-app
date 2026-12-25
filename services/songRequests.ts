import { create } from 'zustand';

import { askSong, deleteSongRequest, failSongRequest, findSongRequest, listSongRequests, type AskResult, type SongRequest } from '@/services/db/songRequests';
import { importSongHints } from '@/services/db/songHints';
import { linkSongs, sendWant, setLinkEnabled } from '@/services/link';
import { getSyncSettings } from '@/services/sync';
import { readHintFile, type HintFile } from '@/utils/songHints';
import type { SongAsk, SongProgress, SongReason, SongsFromPc } from '@/utils/songWire';

/**
 * Asking the PC for a song's English from the phone (docs/songs.md 18): what is wanted (services/db/songRequests.ts), where
 * each one stands, and taking in what the PC sends. The link (services/link.ts) only carries the messages.
 */

export interface SongRequestView {
  /** `waiting`: no word from the PC on this connection yet, or no connection. */
  state: 'waiting' | SongProgress['state'];
  done: number;
  total: number;
  /** With `blocked` and `failed`. */
  reason: SongReason | null;
}

interface SongRequestsState {
  /** By song id. */
  songs: ReadonlyMap<number, SongRequestView>;
  /** Goes up when a song's English came in; `arrived` says whose. */
  version: number;
  arrived: number | null;
}

export const useSongRequests = create<SongRequestsState>()(() => ({ songs: new Map(), version: 0, arrived: null }));

let requests: SongRequest[] = [];
/** What the PC last said, on this connection. */
let progress = new Map<string, SongProgress>();
const keyOf = (ask: SongAsk) => `${ask.source} ${ask.song}`;

/** Reads and writes of the requests run one at a time, so an older read never lands over a newer one. */
let queue: Promise<unknown> = Promise.resolve();
function inOrder<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task);
  queue = next.catch(() => undefined);
  return next;
}

const WAITING: SongRequestView = { state: 'waiting', done: 0, total: 0, reason: null };

function view(request: SongRequest): SongRequestView {
  if (request.problem) return { state: 'failed', done: 0, total: 0, reason: request.problem };
  const said = progress.get(keyOf(request));
  return said ? { state: said.state, done: said.done, total: said.total, reason: said.reason } : WAITING;
}

function publish(arrived?: number): void {
  const songs = new Map(requests.map((r) => [r.songId, view(r)]));
  useSongRequests.setState((s) => (arrived === undefined ? { songs } : { songs, arrived, version: s.version + 1 }));
}

async function refresh(arrived?: number): Promise<void> {
  requests = await listSongRequests();
  publish(arrived);
}

const openAsks = (): SongAsk[] => requests.filter((r) => !r.problem).map(({ source, song }) => ({ source, song }));

/** Reads the requests again (at startup, after a song is removed or a translation found); tells the PC if what is wanted changed. */
export async function loadSongRequests(): Promise<void> {
  const changed = await inOrder(async () => {
    const before = JSON.stringify(openAsks());
    await refresh();
    return JSON.stringify(openAsks()) !== before;
  });
  if (changed) await sendWant();
}

/** Asks the PC for the song's English, turning the link on if it is off: the learner asked to connect. */
export async function askPc(songId: number): Promise<AskResult> {
  const result = await inOrder(async () => {
    const asked = await askSong(songId);
    if (asked !== 'ok') return asked;
    await refresh();
    return asked;
  });
  if (result !== 'ok') return result;
  if (!(await getSyncSettings()).linkEnabled) await setLinkEnabled(true);
  await sendWant();
  return result;
}

export async function cancelAsk(songId: number): Promise<void> {
  await inOrder(async () => {
    await deleteSongRequest(songId);
    await refresh();
  });
  await sendWant();
}

/** Where the wanted songs stand. A failed one is stored as such, so it isn't wanted any more. */
async function takeState(songs: readonly SongProgress[]): Promise<boolean> {
  progress = new Map(songs.filter((s) => s.state !== 'failed').map((s) => [keyOf(s), s]));
  let failed = false;
  for (const s of songs) if (s.state === 'failed') failed = (await failSongRequest(s.source, s.song, s.reason ?? 'failed')) || failed;
  if (failed) await refresh();
  else publish();
  return failed;
}

/**
 * A finished song's file, only for an open request. Stored or refused, the request ends; a save that throws keeps it, so
 * the PC sends the file again.
 */
async function takeFile(source: string, song: string, text: string): Promise<boolean> {
  const songId = await findSongRequest(source, song);
  if (songId === null) return false;
  let file: HintFile | null = null;
  try {
    file = readHintFile(text);
  } catch {
    // damaged, or from a newer reader
  }
  const result = file?.source === source ? await importSongHints(songId, file) : null;
  if (result?.status === 'ok' || result?.status === 'no-song') await deleteSongRequest(songId);
  else await failSongRequest(source, song, result ? 'lyrics' : 'failed');
  progress.delete(keyOf({ source, song }));
  await refresh(result?.status === 'ok' ? songId : undefined);
  return true;
}

async function take(message: SongsFromPc): Promise<void> {
  const changed = await inOrder(() => (message.op === 'state' ? takeState(message.songs) : takeFile(message.source, message.song, message.text)));
  if (changed) await sendWant();
}

linkSongs({
  want: () =>
    inOrder(async () => {
      await refresh();
      return openAsks();
    }),
  take,
  lost: () => {
    progress = new Map();
    publish();
  },
});
