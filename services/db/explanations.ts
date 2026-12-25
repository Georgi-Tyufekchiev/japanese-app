import { explainKey, type ExplainPoint, type LineExplanation, type ProviderId } from '@/utils/explain';
import { MODELS, type AiModel } from '@/utils/explainModels';

import { getDatabase } from './connection';
import type { Database } from './dbTypes';
import { runInTransactionAsync } from './transaction';

/**
 * AI explanations of lines, what asking for them has cost, and the songs waiting to be explained; made on demand like
 * `song_requests`. Device-local: no schema version, never in a backup, restore or sync, no tombstones. The spending limit
 * and its settings live here rather than in `settings`, so a restore or sync can never raise it.
 */

export async function ensureExplainTables(): Promise<void> {
  await getDatabase().execAsync(
    `CREATE TABLE IF NOT EXISTS line_explanations (
       key        TEXT PRIMARY KEY,
       text       TEXT NOT NULL,
       points     TEXT NOT NULL,
       unsure     INTEGER NOT NULL,
       model      TEXT NOT NULL,
       created_at TEXT NOT NULL
     );
     CREATE TABLE IF NOT EXISTS ai_usage (
       id       INTEGER PRIMARY KEY AUTOINCREMENT,
       at       TEXT NOT NULL,
       day      TEXT NOT NULL,
       month    TEXT NOT NULL,
       provider TEXT NOT NULL,
       model    TEXT NOT NULL,
       free     INTEGER NOT NULL,
       reserved REAL NOT NULL,
       used     REAL
     );
     CREATE TABLE IF NOT EXISTS ai_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
     CREATE TABLE IF NOT EXISTS explain_queue (
       song_id  INTEGER PRIMARY KEY,
       asked_at TEXT NOT NULL,
       state    TEXT NOT NULL,
       done     INTEGER NOT NULL,
       total    INTEGER NOT NULL,
       problem  TEXT
     )`,
  );
}

async function database(): Promise<Database> {
  await ensureExplainTables();
  return getDatabase();
}

/**
 * A write that another transaction's rollback cannot take with it: the connection is shared, so a bare statement run while
 * one is open would belong to it, and a reservation must outlive whatever else fails.
 */
async function write<T>(task: (db: Database) => Promise<T>): Promise<T> {
  return runInTransactionAsync(await database(), task);
}

// ---- explanations ----

interface LineRow {
  key: string;
  text: string;
  points: string;
  unsure: number;
  model: string;
  created_at: string;
}

function explanationOf(row: LineRow): LineExplanation | null {
  try {
    return { key: row.key, text: row.text, points: JSON.parse(row.points) as ExplainPoint[], unsure: row.unsure === 1, model: row.model, createdAt: row.created_at };
  } catch {
    return null;
  }
}

export async function getExplanations(keys: readonly string[]): Promise<Map<string, LineExplanation>> {
  const db = await database();
  const rows = await db.getAllAsync<LineRow>('SELECT * FROM line_explanations WHERE key IN (SELECT value FROM json_each(?))', JSON.stringify(keys));
  const found = new Map<string, LineExplanation>();
  for (const row of rows) {
    const explanation = explanationOf(row);
    if (explanation) found.set(row.key, explanation);
  }
  return found;
}

/** The explanation of a line of the song or video named `title` (`explainKey`). */
export async function getExplanation(text: string, title: string | null): Promise<LineExplanation | null> {
  const key = explainKey(text, title);
  return key ? ((await getExplanations([key])).get(key) ?? null) : null;
}

export async function saveExplanations(explanations: readonly LineExplanation[]): Promise<void> {
  if (explanations.length === 0) return;
  await write(async (db) => {
    for (const e of explanations) {
      await db.runAsync(
        'INSERT OR REPLACE INTO line_explanations (key, text, points, unsure, model, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        e.key,
        e.text,
        JSON.stringify(e.points),
        e.unsure ? 1 : 0,
        e.model,
        e.createdAt,
      );
    }
  });
}

/** The lines that have something to show: an empty answer is kept, so it isn't paid for twice, but explains nothing. */
export async function listExplainedKeys(): Promise<Set<string>> {
  const rows = await (await database()).getAllAsync<{ key: string }>("SELECT key FROM line_explanations WHERE points <> '[]'");
  return new Set(rows.map((r) => r.key));
}

export async function countExplanations(): Promise<number> {
  const row = await (await database()).getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM line_explanations');
  return row?.n ?? 0;
}

// ---- state and settings ----

export async function getAiState(key: string): Promise<string | null> {
  const row = await (await database()).getFirstAsync<{ value: string }>('SELECT value FROM ai_state WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setAiState(key: string, value: string): Promise<void> {
  await write((db) => db.runAsync('INSERT OR REPLACE INTO ai_state (key, value) VALUES (?, ?)', key, value));
}

export interface AiSettings {
  provider: ProviderId | null;
  /** Asked for one line on a tap. */
  model: Record<ProviderId, string>;
  /** Asked for whole songs. */
  songModel: Record<ProviderId, string>;
  monthlyLimitUsd: number;
  /** The learner said the Gemini key is a free one: its requests count as 0 dollars. */
  geminiFree: boolean;
}

export const LIMIT_CHOICES = [0.5, 1, 2, 5] as const;
export const DEFAULT_LIMIT_USD = 1;
/** No stored value, however it got there, allows more than this a month. */
export const HARD_MAX_USD = 5;
export const PAID_PER_DAY = 150;

const PROVIDERS: readonly ProviderId[] = ['gemini', 'claude', 'openai'];

const limitOf = (value: unknown): number => (typeof value === 'number' && value >= 0 ? Math.min(value, HARD_MAX_USD) : DEFAULT_LIMIT_USD);

type Models = Record<ProviderId, string>;

/** The model chosen for each service, or its strong or light one. */
function modelsOf(chosen: Partial<Record<ProviderId, unknown>> | undefined, strong: boolean): Models {
  const of = (provider: ProviderId): string => {
    const own = MODELS.filter((m) => m.provider === provider);
    return (own.find((m) => m.id === chosen?.[provider]) ?? own.find((m) => m.strong === strong)!).id;
  };
  return { gemini: of('gemini'), claude: of('claude'), openai: of('openai') };
}

/** Whatever is stored or asked for, as settings that hold. */
function settingsOf(raw: unknown): AiSettings {
  const s = (raw !== null && typeof raw === 'object' ? raw : {}) as { provider?: unknown; model?: Partial<Record<ProviderId, unknown>>; songModel?: Partial<Record<ProviderId, unknown>>; monthlyLimitUsd?: unknown; geminiFree?: unknown };
  return {
    provider: PROVIDERS.find((p) => p === s.provider) ?? null,
    // One line is asked where something is unclear; songs are many lines, where the strong model would use up the limit.
    model: modelsOf(s.model, true),
    songModel: modelsOf(s.songModel, false),
    monthlyLimitUsd: limitOf(s.monthlyLimitUsd),
    geminiFree: s.geminiFree === true,
  };
}

export const DEFAULT_SETTINGS: AiSettings = settingsOf(null);

export async function getAiSettings(): Promise<AiSettings> {
  const stored = await getAiState('settings');
  try {
    return settingsOf(stored === null ? null : JSON.parse(stored));
  } catch {
    return settingsOf(null);
  }
}

export type AiSettingsChange = Partial<Omit<AiSettings, 'model' | 'songModel'>> & { model?: Partial<Models>; songModel?: Partial<Models> };

export async function setAiSettings(changes: AiSettingsChange): Promise<AiSettings> {
  const now = await getAiSettings();
  const next = settingsOf({ ...now, ...changes, model: { ...now.model, ...changes.model }, songModel: { ...now.songModel, ...changes.songModel } });
  await setAiState('settings', JSON.stringify(next));
  return next;
}

// ---- the ledger ----

const two = (n: number): string => String(n).padStart(2, '0');
/** Local, as the learner's month and day are. */
const monthOf = (d: Date): string => `${d.getFullYear()}-${two(d.getMonth() + 1)}`;
const dayOf = (d: Date): string => `${monthOf(d)}-${two(d.getDate())}`;

/** A clock moved back does not open an old month or day again: the latest one the ledger has seen holds. */
const MONTH = 'max(?, COALESCE((SELECT max(month) FROM ai_usage), ?))';
const DAY = 'max(?, COALESCE((SELECT max(day) FROM ai_usage), ?))';
const SPENT = `(SELECT COALESCE(sum(COALESCE(used, reserved)), 0) FROM ai_usage WHERE free = 0 AND month >= ${MONTH})`;

export type Reserved = { ok: true; id: number } | { ok: false; problem: 'budget' | 'today' };

/**
 * Counts a request against the limit before it is sent, at the most it can cost. The check and the count are one statement,
 * so two requests at once cannot both pass it. Paid requests of every service share the daily cap; free ones count per model.
 */
export async function reserve(model: AiModel, free: boolean, usd: number, now: Date = new Date()): Promise<Reserved> {
  const isFree = free && model.provider === 'gemini' && model.freePerDay !== null;
  const amount = isFree ? 0 : usd;
  // Nothing that is not a positive amount is counted: it would lower the month's sum.
  if (!Number.isFinite(amount) || amount < 0 || (!isFree && amount === 0)) return { ok: false, problem: 'budget' };
  const { monthlyLimitUsd } = await getAiSettings();
  const day = dayOf(now);
  const month = monthOf(now);
  const cap = isFree ? model.freePerDay! : PAID_PER_DAY;
  const scope = isFree ? 'free = 1 AND model = ?' : 'free = 0';
  const scoped = isFree ? [model.id] : [];
  const count = `(SELECT count(*) FROM ai_usage WHERE day >= ${DAY} AND ${scope})`;
  return write(async (db) => {
    const { changes, lastInsertRowId } = await db.runAsync(
      `INSERT INTO ai_usage (at, day, month, provider, model, free, reserved, used)
       SELECT ?, ${DAY}, ${MONTH}, ?, ?, ?, ?, NULL
       WHERE ${count} < ? AND (? = 1 OR ${SPENT} + ? <= ?)`,
      [now.toISOString(), day, day, month, month, model.provider, model.id, isFree ? 1 : 0, amount, day, day, ...scoped, cap, isFree ? 1 : 0, month, month, amount, monthlyLimitUsd],
    );
    if (changes === 1) return { ok: true, id: lastInsertRowId };
    const today = await db.getFirstAsync<{ n: number }>(`SELECT ${count} AS n`, [day, day, ...scoped]);
    return { ok: false, problem: (today?.n ?? 0) >= cap ? 'today' : 'budget' };
  });
}

/** What the request turned out to cost. Without this call the reservation stays counted in full. */
export async function settle(id: number, usd: number): Promise<void> {
  if (!Number.isFinite(usd) || usd < 0) return;
  await write((db) => db.runAsync('UPDATE ai_usage SET used = ? WHERE id = ? AND used IS NULL', usd, id));
}

export interface AiUsage {
  monthUsd: number;
  limitUsd: number;
  /** Requests today, by model id. */
  today: Record<string, number>;
}

export async function getAiUsage(now: Date = new Date()): Promise<AiUsage> {
  const db = await database();
  const day = dayOf(now);
  const month = monthOf(now);
  const spent = await db.getFirstAsync<{ usd: number }>(`SELECT ${SPENT} AS usd`, month, month);
  const rows = await db.getAllAsync<{ model: string; n: number }>(`SELECT model, count(*) AS n FROM ai_usage WHERE day >= ${DAY} GROUP BY model`, day, day);
  return { monthUsd: spent?.usd ?? 0, limitUsd: (await getAiSettings()).monthlyLimitUsd, today: Object.fromEntries(rows.map((r) => [r.model, r.n])) };
}

// ---- the songs waiting ----

export type QueueState = 'waiting' | 'running' | 'paused' | 'done' | 'failed';

export interface QueueRow {
  songId: number;
  askedAt: string;
  state: QueueState;
  /** Lines explained, of the lines there are to explain. */
  done: number;
  total: number;
  problem: string | null;
}

export async function listQueue(): Promise<QueueRow[]> {
  const rows = await (await database()).getAllAsync<{ song_id: number; asked_at: string; state: string; done: number; total: number; problem: string | null }>(
    'SELECT * FROM explain_queue ORDER BY asked_at, song_id',
  );
  return rows.map((r) => ({ songId: r.song_id, askedAt: r.asked_at, state: r.state as QueueState, done: r.done, total: r.total, problem: r.problem }));
}

/** Puts a song at the end of the line, or one that has ended or stopped back into it. */
export async function enqueueSong(songId: number, now: Date = new Date()): Promise<void> {
  await write((db) =>
    db.runAsync(
      `INSERT INTO explain_queue (song_id, asked_at, state, done, total, problem) VALUES (?, ?, 'waiting', 0, 0, NULL)
       ON CONFLICT (song_id) DO UPDATE SET state = 'waiting', problem = NULL, asked_at = CASE WHEN state = 'done' THEN excluded.asked_at ELSE asked_at END
       WHERE state <> 'running'`,
      songId,
      now.toISOString(),
    ),
  );
}

export async function setQueueProgress(songId: number, done: number, total: number): Promise<void> {
  await write((db) => db.runAsync('UPDATE explain_queue SET done = ?, total = ? WHERE song_id = ?', done, total, songId));
}

/** Moves every song in one of the `from` states (or just `songId`) to `to`. */
export async function moveQueue(from: readonly QueueState[], to: QueueState, problem: string | null = null, songId: number | null = null): Promise<void> {
  await write((db) =>
    db.runAsync(
      `UPDATE explain_queue SET state = ?, problem = ?
       WHERE state IN (SELECT value FROM json_each(?)) AND (? IS NULL OR song_id = ?)`,
      to,
      problem,
      JSON.stringify(from),
      songId,
      songId,
    ),
  );
}

export async function removeFromQueue(songId: number): Promise<void> {
  await write((db) => db.runAsync('DELETE FROM explain_queue WHERE song_id = ?', songId));
}
