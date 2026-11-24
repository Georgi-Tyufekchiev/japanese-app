import { isSavedLineSource, type SavedLineSource } from '@/utils/savedLines';
import type { BindParams, BindValue } from '@/services/db/dbTypes';

/**
 * Messages between a client (Study's page; later the side panel, the popup and, through `api` only, the content
 * scripts) and the database worker (docs/pc-reader.md 6.3).
 */

/** The `sql` level: the four methods of the shared `Database` interface, forwarded as they are. */
export type SqlOp = 'all' | 'first' | 'run' | 'exec';

export interface SqlRequest {
  id: number;
  kind: 'sql';
  op: SqlOp;
  sql: string;
  params: BindParams;
}

export type Response = { id: number; ok: true; value: unknown } | { id: number; ok: false; error: string };

/** What the worker says once, after starting: ready, or why not. */
export type WorkerStatus =
  | { kind: 'ready' }
  /** Another tab already has the database open (opfs-sahpool allows one connection). */
  | { kind: 'busy' }
  | { kind: 'failed'; message: string };

/** Input limits (pc-reader.md 10.2): a malformed or oversized request is refused before it reaches SQLite. */
export const LIMITS = {
  /** One statement or script; a restore's largest is far smaller. */
  sqlChars: 200_000,
  /** SQLite's own default for bound parameters. */
  params: 32_766,
} as const;

const OPS: readonly SqlOp[] = ['all', 'first', 'run', 'exec'];

const isBindValue = (value: unknown): value is BindValue =>
  value === null ||
  typeof value === 'string' ||
  typeof value === 'number' ||
  typeof value === 'boolean' ||
  value instanceof Uint8Array;

/** The request, checked; throws with the reason when it is not one a client may send. */
export function checkSqlRequest(message: unknown): SqlRequest {
  const m = message as Partial<SqlRequest> | null;
  if (!m || typeof m !== 'object' || m.kind !== 'sql' || typeof m.id !== 'number') throw new Error('Not a request.');
  if (!OPS.includes(m.op as SqlOp)) throw new Error('Unknown operation.');
  if (typeof m.sql !== 'string' || m.sql.length > LIMITS.sqlChars) throw new Error('SQL missing or too long.');
  const params = m.params;
  const values = Array.isArray(params) ? params : params && typeof params === 'object' ? Object.values(params) : null;
  if (!values || values.length > LIMITS.params || !values.every(isBindValue)) throw new Error('Bad parameters.');
  return m as SqlRequest;
}

/** What a connected client may do (pc-reader.md 10.3): extension pages get `sql`; content scripts only `api`. */
export interface ClientRights {
  sql: boolean;
}

/** From the offscreen document to the worker: each client's requests, tagged with who sent them. */
export type ToWorker =
  | { kind: 'connect'; client: string; rights: ClientRights }
  | { kind: 'disconnect'; client: string }
  | { kind: 'request'; client: string; request: unknown };

/** From the worker: its status once, then each answer with the client it is for. */
export type FromWorker = WorkerStatus | { client: string; response: Response };

/** The runtime port every client opens to the offscreen document. */
export const DB_PORT = 'onigi-reader:db';

/** On a client's port: the database's status once, then answers. */
export type PortMessage = { kind: 'status'; status: WorkerStatus } | Response;

/**
 * The `api` level (pc-reader.md 6.3): a few calls that run inside the offscreen document, so a subtitle track is
 * one message and a content script never sends SQL. Each can only do what the overlay does.
 */
export type ApiCall =
  | { call: 'breakdown'; lines: string[] }
  | { call: 'knowledge'; wordIds: number[] }
  | { call: 'setKnown'; wordId: number; known: boolean }
  /** Marks several words known or not known (the transcript's new words, Select). */
  | { call: 'setKnownMany'; wordIds: number[]; known: boolean }
  /** Where the words already all are (My words, lists), and every list, for "Save to…" (4.7). */
  | { call: 'places'; wordIds: number[] }
  /**
   * Adds the words to My words and / or lists; `newList` is created (or found by name) first. Never removes.
   * `line`: the line kept with the word (one word only; saved lines, 4.7, 5.2).
   */
  | { call: 'save'; wordIds: number[]; myWords: boolean; listIds: number[]; newList: string | null; line: LineToKeep | null }
  /** Saves a line on its own, with no word (mined from a video or song, 4.7); saving it again updates it. */
  | { call: 'saveLine'; line: LineToKeep }
  /** The keys of the lines already mined on their own from one video or song, so ＋ shows ✓ on them from the start. */
  | { call: 'minedKeys'; sourceKind: SavedLineSource; sourceRef: string }
  /** Takes back a line just saved (Undo, only for a line that save made); `key` is what saveLine answered. */
  | { call: 'deleteLine'; key: string }
  /** The sound of a saved line (WebM / Opus as base64), kept on this PC only (4.7); the line must exist. */
  | { call: 'saveClip'; key: string; data: string }
  /** A saved line's clip as base64, or null when it has none. */
  | { call: 'getClip'; key: string };

/** A video's line, kept with a word (KanjiApp's saved lines). */
export interface LineToKeep {
  text: string;
  translation: string;
  /** Who wrote `translation`: absent = the video's own English, `ai:<model>` = the local AI (KanjiApp's `translation_by`). */
  translationBy?: string | null;
  sourceKind: SavedLineSource;
  sourceRef: string;
  sourceTitle: string;
  startMs: number;
  endMs: number;
}

export type ApiRequest = { id: number; kind: 'api' } & ApiCall;

/** A track's worth of lines (pc-reader.md 10.2: at most 10,000 cues of at most 500 characters). */
export const API_LIMITS = { lines: 10_000, lineChars: 500, wordIds: 50_000, listIds: 500, listName: 80, bulkWords: 5_000, sourceRef: 200, sourceTitle: 200, lineKey: 300, clipChars: 400_000 } as const;

const isWordId = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;
/** One word or more, at most a bulk action's worth. */
const isWordIds = (value: unknown): value is number[] =>
  Array.isArray(value) && value.length > 0 && value.length <= API_LIMITS.bulkWords && value.every(isWordId);

const isTime = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < 100 * 3600_000;
const isText = (value: unknown, max: number, empty = false): value is string =>
  typeof value === 'string' && value.length <= max && (empty || value.trim().length > 0);

/** A saved line's reference: the video id, watch id, file name or URL, in URL characters only. */
const isSourceRef = (value: unknown): value is string => isText(value, API_LIMITS.sourceRef) && /^[\w.:/?=&%-]+$/.test(value);

/** A line to keep, checked field by field; only the fields it knows are kept. */
function checkLine(value: unknown): LineToKeep {
  const l = value as Partial<LineToKeep> | null;
  if (typeof l !== 'object' || l === null) throw new Error('Bad line.');
  if (!isText(l.text, API_LIMITS.lineChars) || !isText(l.translation, API_LIMITS.lineChars, true)) throw new Error('Bad line text.');
  if (!isSavedLineSource(l.sourceKind) || !isSourceRef(l.sourceRef)) throw new Error('Bad line source.');
  if (!isText(l.sourceTitle, API_LIMITS.sourceTitle, true)) throw new Error('Bad line title.');
  if (!isTime(l.startMs) || !isTime(l.endMs) || l.endMs < l.startMs) throw new Error('Bad line times.');
  const by = l.translationBy ?? null;
  if (by !== null && (typeof by !== 'string' || !/^ai:[\w.:-]{1,60}$/.test(by) || !l.translation.trim())) throw new Error('Bad line translation mark.');
  const { text, translation, sourceKind, sourceRef, sourceTitle, startMs, endMs } = l;
  return { text, translation, translationBy: by, sourceKind, sourceRef, sourceTitle, startMs, endMs };
}

/** The api request, checked; throws with the reason when it is not one a client may send. */
export function checkApiRequest(message: unknown): ApiRequest {
  const m = message as Partial<ApiRequest> & Record<string, unknown>;
  if (!m || typeof m !== 'object' || m.kind !== 'api' || typeof m.id !== 'number') throw new Error('Not a request.');
  switch (m.call) {
    case 'breakdown': {
      const lines = m.lines;
      if (!Array.isArray(lines) || lines.length > API_LIMITS.lines) throw new Error('Too many lines.');
      if (!lines.every((line) => typeof line === 'string' && line.length <= API_LIMITS.lineChars)) throw new Error('Bad line.');
      return { id: m.id, kind: 'api', call: 'breakdown', lines };
    }
    case 'knowledge': {
      const ids = m.wordIds;
      if (!Array.isArray(ids) || ids.length > API_LIMITS.wordIds || !ids.every(isWordId)) throw new Error('Bad word ids.');
      return { id: m.id, kind: 'api', call: 'knowledge', wordIds: ids };
    }
    case 'setKnown':
      if (!isWordId(m.wordId) || typeof m.known !== 'boolean') throw new Error('Bad word.');
      return { id: m.id, kind: 'api', call: 'setKnown', wordId: m.wordId, known: m.known };
    case 'setKnownMany':
      if (!isWordIds(m.wordIds) || typeof m.known !== 'boolean') throw new Error('Bad words.');
      return { id: m.id, kind: 'api', call: 'setKnownMany', wordIds: m.wordIds, known: m.known };
    case 'places':
      if (!isWordIds(m.wordIds)) throw new Error('Bad words.');
      return { id: m.id, kind: 'api', call: 'places', wordIds: m.wordIds };
    case 'save': {
      const listIds = m.listIds;
      const newList = m.newList;
      if (!isWordIds(m.wordIds) || typeof m.myWords !== 'boolean') throw new Error('Bad words.');
      if (!Array.isArray(listIds) || listIds.length > API_LIMITS.listIds || !listIds.every(isWordId)) throw new Error('Bad lists.');
      if (newList !== null && (typeof newList !== 'string' || !newList.trim() || newList.length > API_LIMITS.listName))
        throw new Error('Bad list name.');
      const line = m.line === undefined || m.line === null ? null : checkLine(m.line);
      if (line && m.wordIds.length !== 1) throw new Error('A line is kept with one word.');
      return { id: m.id, kind: 'api', call: 'save', wordIds: m.wordIds, myWords: m.myWords, listIds, newList, line };
    }
    case 'saveLine':
      return { id: m.id, kind: 'api', call: 'saveLine', line: checkLine(m.line) };
    case 'minedKeys':
      if (!isSavedLineSource(m.sourceKind) || !isSourceRef(m.sourceRef)) throw new Error('Bad source.');
      return { id: m.id, kind: 'api', call: 'minedKeys', sourceKind: m.sourceKind, sourceRef: m.sourceRef };
    case 'deleteLine':
      if (!isText(m.key, API_LIMITS.lineKey)) throw new Error('Bad line.');
      return { id: m.id, kind: 'api', call: 'deleteLine', key: m.key };
    case 'saveClip':
      if (!isText(m.key, API_LIMITS.lineKey)) throw new Error('Bad line.');
      if (typeof m.data !== 'string' || m.data.length > API_LIMITS.clipChars || !/^[A-Za-z0-9+/]+={0,2}$/.test(m.data)) throw new Error('Bad clip.');
      return { id: m.id, kind: 'api', call: 'saveClip', key: m.key, data: m.data };
    case 'getClip':
      if (!isText(m.key, API_LIMITS.lineKey)) throw new Error('Bad line.');
      return { id: m.id, kind: 'api', call: 'getClip', key: m.key };
    default:
      throw new Error('Unknown call.');
  }
}

// ---------------------------------------------------------------------------
// Data changed outside Study: the offscreen document tells the extension's pages
// ---------------------------------------------------------------------------

/**
 * Broadcast by the offscreen document (runtime.sendMessage) after the learner's data changed outside Study: a link
 * sync was applied, or the overlay wrote something through the `api` level. Open Study pages load again.
 */
export const DATA_CHANGED_MESSAGE = 'onigi-reader:data-changed';

/** The api calls that write the learner's data (the rest only read). */
const WRITING_CALLS: ReadonlySet<ApiCall['call']> = new Set(['setKnown', 'setKnownMany', 'save', 'saveLine', 'deleteLine', 'saveClip']);

export const changesData = (call: ApiCall['call']): boolean => WRITING_CALLS.has(call);

/** Whether a runtime message is the offscreen document's "data changed" (a content script can't send one). */
export function isDataChanged(message: unknown, sender: { id?: string; tab?: unknown; url?: string }, extensionId: string): boolean {
  return (
    (message as { type?: unknown } | null)?.type === DATA_CHANGED_MESSAGE &&
    sender.id === extensionId &&
    !sender.tab &&
    !!sender.url?.endsWith('/offscreen.html')
  );
}
