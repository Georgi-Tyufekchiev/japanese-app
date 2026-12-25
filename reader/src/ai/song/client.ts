import { browser } from 'wxt/browser';
import { create } from 'zustand';

import type { LyricLine } from '../../lyrics/types';
import { AI_SETTINGS_KEY, DEFAULT_AI_SETTINGS, readAiSettings } from '../translate';
import {
  SONG_PREP_CLEANUP_MESSAGE,
  SONG_PREP_EXPORT_MESSAGE,
  SONG_PREP_PORT,
  SONG_PREP_REMOVE_MESSAGE,
  SONG_PREP_STATUS_MESSAGE,
  type SongPrepMode,
  type SongPrepPageMessage,
  type SongPrepStatus,
  type SongPrepWorkerMessage,
  type SongRequest,
} from './messages';

/**
 * The page's side of preparing a song (docs/batch-c-song-translation.md C4): one state per tab, shared by every lyrics
 * panel. Opening a song only asks what is stored. The one port, which starts a run, is opened by `startPreparation`,
 * called from the learner's click and nowhere else. Nothing here goes into the overlay's English.
 */

export const PING_MS = 20_000;
/** No answer for this long: the background script is gone, though something may still hold the port open. */
export const SILENT_MS = 45_000;
const TICK_MS = 5_000;

export interface SongInput extends SongRequest {
  lyrics: readonly LyricLine[];
  /** What makes it another request: the source, each row's English and alignment. */
  key: string;
}

interface PreparedState {
  /** The lines the status belongs to (that array, not an equal one). */
  lyrics: readonly LyricLine[] | null;
  input: SongInput | null;
  status: SongPrepStatus | null;
  /** This tab holds the run. */
  running: boolean;
  /** The model chosen in Settings. */
  model: string;
}

export const usePrepared = create<PreparedState>(() => ({ lyrics: null, input: null, status: null, running: false, model: DEFAULT_AI_SETTINGS.model }));

const NOTHING: SongPrepStatus = { state: 'none', reason: null, missing: 0, covered: 0, done: 0, failed: 0, unresolved: 0, model: null, rows: [] };

type Port = ReturnType<typeof browser.runtime.connect>;
let port: Port | null = null;
let owner: symbol | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
/** Counts the questions, so a late answer for an earlier one is dropped. */
let asked = 0;

/** Lets the port go. */
function release(): Port | null {
  const open = port;
  if (timer !== null) clearInterval(timer);
  timer = null;
  port = null;
  owner = null;
  if (open) usePrepared.setState({ running: false });
  return open;
}

/** Ends this tab's run, if it has one (closing the port stops it). */
function closeRun(): boolean {
  const open = release();
  if (!open) return false;
  open.disconnect();
  const { status } = usePrepared.getState();
  if (status?.state === 'running') usePrepared.setState({ status: { ...status, state: 'cancelled', reason: null } });
  return true;
}

function interrupted(): void {
  const { status } = usePrepared.getState();
  if (status?.state === 'running') usePrepared.setState({ status: { ...status, state: 'interrupted', reason: null } });
}

/** `justStopped`: the run we closed may not have let go of the slot yet. */
function apply(status: SongPrepStatus | null | undefined, justStopped: boolean): void {
  if (!status) return;
  if (port) {
    // The port speaks for our own run; only the AI being turned off overrides it.
    if (status.state !== 'off') return;
    closeRun();
  }
  usePrepared.setState({ status: justStopped && status.state === 'running' ? { ...status, state: 'cancelled', reason: null } : status });
}

/** A one-shot message about the current rows: storage only, Ollama is never asked. */
async function send(type: typeof SONG_PREP_STATUS_MESSAGE | typeof SONG_PREP_REMOVE_MESSAGE, justStopped: boolean): Promise<void> {
  const { input } = usePrepared.getState();
  if (!input) return;
  const at = ++asked;
  const [model, status] = await Promise.all([
    browser.storage.local
      .get(AI_SETTINGS_KEY)
      .then((stored) => readAiSettings(stored[AI_SETTINGS_KEY]).model)
      .catch(() => DEFAULT_AI_SETTINGS.model),
    (browser.runtime.sendMessage({ type, source: input.source, rows: input.rows }) as Promise<SongPrepStatus | null>).catch(() => null),
  ]);
  if (at !== asked) return;
  usePrepared.setState({ model });
  apply(status, justStopped);
}

/**
 * The lines on screen and what would be sent for them. Another song, or other English, stops our run and asks how the
 * song stands, once. `input` null with the same lines: not ready to say (the words are still being read).
 */
export function openSong(lyrics: readonly LyricLine[], input: SongInput | null): void {
  const now = usePrepared.getState();
  if (!input) {
    if (!now.lyrics || now.lyrics === lyrics) return;
    asked++;
    closeRun();
    usePrepared.setState({ lyrics: null, input: null, status: null });
    return;
  }
  if (now.lyrics === lyrics && now.input?.key === input.key) return;
  const stopped = closeRun();
  usePrepared.setState({ lyrics, input, status: null });
  void send(SONG_PREP_STATUS_MESSAGE, stopped);
}

/** Asks again (the AI was turned on or off, or the model changed). */
export const refreshPreparation = () => send(SONG_PREP_STATUS_MESSAGE, false);

/** The learner's click: Start, Resume, Retry failed. `by` is the panel that asked, so its closing stops the run. */
export function startPreparation(mode: SongPrepMode, by: symbol): void {
  const { input, status } = usePrepared.getState();
  if (!input || port) return;
  asked++;
  const open = browser.runtime.connect({ name: SONG_PREP_PORT });
  port = open;
  owner = by;
  const post = (message: SongPrepPageMessage) => {
    try {
      open.postMessage(message);
    } catch {
      // Gone: the disconnect or the silence says so.
    }
  };
  let heard = Date.now();
  let pinged = heard;
  let ticked = heard;
  open.onMessage.addListener((data: unknown) => {
    if (port !== open) return;
    heard = Date.now();
    const message = data as SongPrepWorkerMessage;
    if (message.type === 'status') usePrepared.setState({ status: message.status });
    else if (message.type === 'confirm') {
      const current = usePrepared.getState().input;
      if (current) post({ type: 'confirm', token: message.token, source: current.source, rows: current.rows });
    } else if (message.type === 'end') {
      release()?.disconnect();
      usePrepared.setState({ status: message.status });
    }
  });
  open.onDisconnect.addListener(() => {
    if (port !== open) return;
    release();
    interrupted();
  });
  usePrepared.setState({ running: true, status: { ...(status ?? NOTHING), state: 'running', reason: null, done: 0, failed: 0, unresolved: 0 } });
  timer = setInterval(() => {
    const time = Date.now();
    // A hidden tab's timers are held back: the silence then was ours.
    if (time - ticked > 3 * TICK_MS) heard = time;
    ticked = time;
    if (time - heard >= SILENT_MS) {
      release()?.disconnect();
      interrupted();
    } else if (time - pinged >= PING_MS) {
      pinged = time;
      post({ type: 'ping' });
    }
  }, TICK_MS);
  post({ type: 'start', mode, source: input.source, rows: input.rows });
}

/** Stop: the run says how it ended. */
export function stopPreparation(): void {
  try {
    port?.postMessage({ type: 'stop' } satisfies SongPrepPageMessage);
  } catch {
    closeRun();
  }
}

/** The panel that started the run is going away. */
export function leavePreparation(by: symbol): void {
  if (owner === by) closeRun();
}

export async function removePrepared(): Promise<void> {
  const stopped = closeRun();
  await send(SONG_PREP_REMOVE_MESSAGE, stopped);
}

/** The learner's click: the phone file of this song. Null when there is none, or another song came on screen meanwhile. */
export async function exportPrepared(): Promise<string | null> {
  const { input } = usePrepared.getState();
  if (!input) return null;
  const message = { type: SONG_PREP_EXPORT_MESSAGE, source: input.source, rows: input.rows };
  const text = await (browser.runtime.sendMessage(message) as Promise<string | null>).catch(() => null);
  return usePrepared.getState().lyrics === input.lyrics ? (text ?? null) : null;
}

export async function freeSongSpace(): Promise<void> {
  await (browser.runtime.sendMessage({ type: SONG_PREP_CLEANUP_MESSAGE }) as Promise<unknown>).catch(() => false);
  await refreshPreparation();
}
