import type { SongRow } from './plan';

/**
 * What a page and the background script say to each other about a prepared song
 * (docs/batch-c-song-translation.md C4). A page gives the source and its rows, nothing else: never a model, an address
 * or a prompt. Everything from a page is read here before anything acts on it.
 */

/** Opened only by the learner's click (Start, Resume, Retry failed); closing it stops the run. */
export const SONG_PREP_PORT = 'onigi-song-prep';
/** One-shot messages: storage only, Ollama is never asked. */
export const SONG_PREP_STATUS_MESSAGE = 'onigi-reader:song-prep-status';
export const SONG_PREP_REMOVE_MESSAGE = 'onigi-reader:song-prep-remove';
export const SONG_PREP_CLEANUP_MESSAGE = 'onigi-reader:song-prep-cleanup';
/** Answers the phone file's text, or null. */
export const SONG_PREP_EXPORT_MESSAGE = 'onigi-reader:song-prep-export';

export type SongPrepMode = 'start' | 'resume' | 'retry';

export interface SongRequest {
  source: string;
  rows: SongRow[];
}

export interface SongPrepStatus {
  state: 'none' | 'covered' | 'running' | 'ready' | 'partial' | 'interrupted' | 'cancelled' | 'failed' | 'stale' | 'busy' | 'off';
  reason: string | null;
  /** Lines wanting English now. */
  missing: number;
  /** Lines with English of the source's own. */
  covered: number;
  done: number;
  failed: number;
  unresolved: number;
  /** The model of the English being shown, or of the running job. */
  model: string | null;
  /** From the published revision only. */
  rows: { index: number; english: string }[];
}

export type SongPrepPageMessage =
  | ({ type: 'start'; mode: SongPrepMode } & SongRequest)
  | { type: 'stop' }
  | { type: 'ping' }
  /** The page's rows again, asked for just before publishing. */
  | ({ type: 'confirm'; token: string } & SongRequest);

export type SongPrepWorkerMessage =
  | { type: 'status'; status: SongPrepStatus }
  | { type: 'confirm'; token: string }
  | { type: 'pong' }
  | { type: 'end'; status: SongPrepStatus };

const MAX_ROWS = 1000;
const MAX_TEXT = 500;
const MAX_TOTAL = 200_000;
const SOURCE = /^lrclib:([1-9]\d{0,15})$/;

export function readSongRequest(data: unknown): SongRequest | null {
  const m = data as { source?: unknown; rows?: unknown } | null;
  if (!m || typeof m.source !== 'string' || !Array.isArray(m.rows)) return null;
  const id = SOURCE.exec(m.source)?.[1];
  if (!id || !Number.isSafeInteger(Number(id))) return null;
  if (m.rows.length < 1 || m.rows.length > MAX_ROWS) return null;
  const rows: SongRow[] = [];
  let total = 0;
  for (const value of m.rows as unknown[]) {
    const row = value as Partial<SongRow> | null;
    if (!row || typeof row.text !== 'string' || row.text.length > MAX_TEXT) return null;
    if (row.english !== null && (typeof row.english !== 'string' || row.english.length > MAX_TEXT)) return null;
    if (row.alignment !== 'own' && row.alignment !== 'uncertain') return null;
    total += row.text.length + (row.english?.length ?? 0);
    rows.push({ text: row.text, english: row.english, alignment: row.alignment });
  }
  return total > MAX_TOTAL ? null : { source: m.source, rows };
}

export function readPortMessage(data: unknown): SongPrepPageMessage | null {
  const m = data as { type?: unknown; mode?: unknown; token?: unknown } | null;
  if (!m) return null;
  if (m.type === 'stop' || m.type === 'ping') return { type: m.type };
  const request = readSongRequest(data);
  if (!request) return null;
  if (m.type === 'start' && (m.mode === 'start' || m.mode === 'resume' || m.mode === 'retry')) return { type: 'start', mode: m.mode, ...request };
  if (m.type === 'confirm' && typeof m.token === 'string' && m.token.length <= 100) return { type: 'confirm', token: m.token, ...request };
  return null;
}
