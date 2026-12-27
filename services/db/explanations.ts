import { explainKey, readTeachingExtras, type FollowKind, type FollowUp, type LineExplanation } from '@/utils/explain';
import { DEFAULT_EFFORTS, DEFAULT_MODELS, EFFORTS, MODELS, type AiModel, type AiUse, type Effort } from '@/utils/explainModels';

import { getDatabase } from './connection';
import type { Database } from './dbTypes';
import { runInTransactionAsync } from './transaction';

/**
 * AI explanations of lines, what asking for them has cost, and the songs waiting to be explained; made on demand like
 * `song_requests`: no schema version, never in a sync. The explanations and follow-ups are in every backup (`createBackup`)
 * and a restore only adds to them; nothing deletes one, so there are no tombstones. The rest stays on the device: the
 * spending limit and its settings live here rather than in `settings`, so a restore or sync can never raise it.
 */

/** What was paid for. */
const ANSWER_TABLES = `CREATE TABLE IF NOT EXISTS line_explanations (
       key        TEXT PRIMARY KEY,
       text       TEXT NOT NULL,
       points     TEXT NOT NULL,
       unsure     INTEGER NOT NULL,
       model      TEXT NOT NULL,
       created_at TEXT NOT NULL
     );
     CREATE TABLE IF NOT EXISTS line_followups (
       key        TEXT NOT NULL,
       kind       TEXT NOT NULL,
       about      TEXT NOT NULL,
       answer     TEXT NOT NULL,
       model      TEXT NOT NULL,
       created_at TEXT NOT NULL,
       PRIMARY KEY (key, kind, about)
     );`;

export async function ensureExplainTables(): Promise<void> {
  await getDatabase().execAsync(
    `${ANSWER_TABLES}
     CREATE TABLE IF NOT EXISTS ai_usage (
       id       INTEGER PRIMARY KEY AUTOINCREMENT,
       at       TEXT NOT NULL,
       day      TEXT NOT NULL,
       month    TEXT NOT NULL,
       provider TEXT NOT NULL,
       model    TEXT NOT NULL,
       free     INTEGER NOT NULL, -- always 0; a table made by an earlier build needs it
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

type Kept = Pick<LineExplanation, 'body' | 'compare' | 'remember'> & Partial<Pick<LineExplanation, 'wordingHash' | 'usage' | 'natural' | 'example' | 'bridge'>>;

/**
 * `points` holds the v2 lesson, including any optional teaching fields. A row from before is a list of reasons by particle, `[{text, why}]`: each
 * reads as a paragraph, so nothing paid for is lost.
 */
function keptOf(points: string, local: boolean): Kept {
  const value = JSON.parse(points) as Partial<Kept> | { text: string; why: string }[];
  if (Array.isArray(value)) return { body: value.map((p) => `${p.text}: ${p.why}`), compare: [], remember: '' };
  const hash = local && typeof value.wordingHash === 'string' && /^[a-f0-9]{64}$/.test(value.wordingHash) ? value.wordingHash : null;
  return { ...(hash ? { wordingHash: hash } : {}), body: value.body ?? [], compare: value.compare ?? [], remember: value.remember ?? '', ...readTeachingExtras(value) };
}

const pointsOf = (e: Kept, local = false): string => JSON.stringify({ v: 2, ...(local && e.wordingHash ? { wordingHash: e.wordingHash } : {}), body: e.body, compare: e.compare, remember: e.remember, ...readTeachingExtras(e) });

function explanationOf(row: LineRow, local = false): LineExplanation | null {
  try {
    return { key: row.key, text: row.text, ...keptOf(row.points, local), unsure: row.unsure === 1, model: row.model, createdAt: row.created_at };
  } catch {
    return null;
  }
}

export async function getExplanations(keys: readonly string[]): Promise<Map<string, LineExplanation>> {
  const db = await database();
  const rows = await db.getAllAsync<LineRow>('SELECT * FROM line_explanations WHERE key IN (SELECT value FROM json_each(?))', JSON.stringify(keys));
  const found = new Map<string, LineExplanation>();
  for (const row of rows) {
    const explanation = explanationOf(row, true);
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
        pointsOf(e, true),
        e.unsure ? 1 : 0,
        e.model,
        e.createdAt,
      );
    }
  });
}

/** The lines that have something to show: an empty answer is kept, so it isn't paid for twice, but explains nothing. */
export async function listExplainedKeys(): Promise<Set<string>> {
  // Empty as an old row has it, and as a new one does; inside a paragraph the quotes are escaped.
  const rows = await (await database()).getAllAsync<{ key: string }>(`SELECT key FROM line_explanations WHERE points <> '[]' AND points NOT LIKE '%"body":[]%'`);
  return new Set(rows.map((r) => r.key));
}

export async function countExplanations(): Promise<number> {
  const row = await (await database()).getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM line_explanations');
  return row?.n ?? 0;
}

// ---- follow-up questions ----

interface FollowRow {
  key: string;
  kind: string;
  about: string;
  answer: string;
  model: string;
  created_at: string;
}

const answerOf = (f: FollowUp): string => JSON.stringify({ body: f.body, lines: f.lines });

function followUpOf(r: FollowRow): FollowUp | null {
  try {
    const answer = JSON.parse(r.answer) as Pick<FollowUp, 'body' | 'lines'>;
    return { key: r.key, kind: r.kind as FollowKind, about: r.about, body: answer.body, lines: answer.lines, model: r.model, createdAt: r.created_at };
  } catch {
    return null;
  }
}

/** Added to the line's other answers. Asking the line again replaces its explanation; what was asked about it stays. */
export async function saveFollowUp(f: FollowUp): Promise<void> {
  await write((db) =>
    db.runAsync(
      'INSERT OR REPLACE INTO line_followups (key, kind, about, answer, model, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      f.key,
      f.kind,
      f.about,
      answerOf(f),
      f.model,
      f.createdAt,
    ),
  );
}

/** The follow-ups kept for a line, oldest first. */
export async function getFollowUps(text: string, title: string | null): Promise<FollowUp[]> {
  const key = explainKey(text, title);
  if (!key) return [];
  const rows = await (await database()).getAllAsync<FollowRow>(
    'SELECT * FROM line_followups WHERE key = ? ORDER BY created_at, rowid',
    key,
  );
  return rows.flatMap((row) => followUpOf(row) ?? []);
}

// ---- backup ----

export interface PaidAnswers {
  explanations: LineExplanation[];
  followUps: FollowUp[];
}

/** Every explanation and follow-up, for a backup. */
export async function allPaidAnswers(): Promise<PaidAnswers> {
  const db = await database();
  const lines = await db.getAllAsync<LineRow>('SELECT * FROM line_explanations ORDER BY key');
  const asked = await db.getAllAsync<FollowRow>('SELECT * FROM line_followups ORDER BY key, created_at, rowid');
  return { explanations: lines.flatMap((row) => explanationOf(row) ?? []), followUps: asked.flatMap((row) => followUpOf(row) ?? []) };
}

/**
 * Adds a backup's answers to the ones here, in the caller's transaction. Nothing paid for is ever lost to a restore: what
 * is only here stays, and of two for the same line or question the newer one does.
 */
export async function addPaidAnswersIn(db: Database, { explanations, followUps }: Partial<PaidAnswers>): Promise<void> {
  if (!explanations?.length && !followUps?.length) return;
  await db.execAsync(ANSWER_TABLES);
  // `WHERE true`: without it SQLite reads ON as a join's.
  if (explanations?.length) {
    await db.runAsync(
      `INSERT INTO line_explanations (key, text, points, unsure, model, created_at)
       SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4, value ->> 5 FROM json_each(?) WHERE true
       ON CONFLICT (key) DO UPDATE SET text = excluded.text, points = excluded.points, unsure = excluded.unsure, model = excluded.model, created_at = excluded.created_at
       WHERE excluded.created_at > created_at`,
      JSON.stringify(explanations.map((e) => [e.key, e.text, pointsOf(e), e.unsure ? 1 : 0, e.model, e.createdAt])),
    );
  }
  if (followUps?.length) {
    await db.runAsync(
      `INSERT INTO line_followups (key, kind, about, answer, model, created_at)
       SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4, value ->> 5 FROM json_each(?) WHERE true
       ON CONFLICT (key, kind, about) DO UPDATE SET answer = excluded.answer, model = excluded.model, created_at = excluded.created_at
       WHERE excluded.created_at > created_at`,
      JSON.stringify(followUps.map((f) => [f.key, f.kind, f.about, answerOf(f), f.model, f.createdAt])),
    );
  }
}

export async function addPaidAnswers(answers: Partial<PaidAnswers>): Promise<void> {
  if (answers.explanations?.length || answers.followUps?.length) await write((db) => addPaidAnswersIn(db, answers));
}

// ---- state and settings ----

// Review candidates are local cache entries, never part of paid-explanation backup or sync.
export async function getReviewRows(keys: readonly string[]): Promise<string[]> {
  if (!keys.length) return [];
  const db = await database();
  const rows = await db.getAllAsync<{ value: string }>(
    'SELECT value FROM ai_state WHERE key IN (SELECT value FROM json_each(?))', JSON.stringify(keys),
  );
  return rows.map((row) => row.value);
}

/** Whether any review answer is kept at all. */
export async function hasReviewRows(): Promise<boolean> {
  return !!(await (await database()).getFirstAsync(`SELECT 1 AS n FROM ai_state WHERE key LIKE 'review-v1:%' OR key LIKE 'review-none-v1:%' LIMIT 1`));
}

export async function saveReviewRows(rows: readonly [string, string][]): Promise<void> {
  if (!rows.length) return;
  await write(async (db) => {
    await db.runAsync(
      `INSERT OR REPLACE INTO ai_state (key, value)
       SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?)`,
      JSON.stringify(rows),
    );
  });
}

export async function getAiState(key: string): Promise<string | null> {
  const row = await (await database()).getFirstAsync<{ value: string }>('SELECT value FROM ai_state WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setAiState(key: string, value: string): Promise<void> {
  await write((db) => db.runAsync('INSERT OR REPLACE INTO ai_state (key, value) VALUES (?, ?)', key, value));
}

export interface AiSettings {
  /** The model chosen for each use; which one is asked also depends on the keys (`modelFor`). */
  models: Record<AiUse, string>;
  /** How long it may think. */
  efforts: Record<AiUse, Effort>;
  monthlyLimitUsd: number;
}

export const LIMIT_CHOICES = [1, 2, 5, 10, 20] as const;
export const DEFAULT_LIMIT_USD = 20;
/** No stored value, however it got there, allows more than this a month. */
export const HARD_MAX_USD = 20;
export const PAID_PER_DAY = 150;

const limitOf = (value: unknown): number => (typeof value === 'number' && value >= 0 ? Math.min(value, HARD_MAX_USD) : DEFAULT_LIMIT_USD);

const modelOf = (use: AiUse, id: unknown): string => MODELS.find((m) => m.id === id)?.id ?? DEFAULT_MODELS[use];
const effortOf = (use: AiUse, value: unknown): Effort => EFFORTS.find((e) => e === value) ?? DEFAULT_EFFORTS[use];

/** Whatever is stored or asked for, as settings that hold. */
function settingsOf(raw: unknown): AiSettings {
  const s = (raw !== null && typeof raw === 'object' ? raw : {}) as { models?: Partial<Record<AiUse, unknown>>; efforts?: Partial<Record<AiUse, unknown>>; monthlyLimitUsd?: unknown };
  return {
    models: { line: modelOf('line', s.models?.line), again: modelOf('again', s.models?.again), songs: modelOf('songs', s.models?.songs) },
    efforts: { line: effortOf('line', s.efforts?.line), again: effortOf('again', s.efforts?.again), songs: effortOf('songs', s.efforts?.songs) },
    monthlyLimitUsd: limitOf(s.monthlyLimitUsd),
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

export type AiSettingsChange = Partial<Omit<AiSettings, 'models' | 'efforts'>> & { models?: Partial<AiSettings['models']>; efforts?: Partial<AiSettings['efforts']> };

export async function setAiSettings(changes: AiSettingsChange): Promise<AiSettings> {
  const now = await getAiSettings();
  const next = settingsOf({ ...now, ...changes, models: { ...now.models, ...changes.models }, efforts: { ...now.efforts, ...changes.efforts } });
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
const SPENT = `(SELECT COALESCE(sum(COALESCE(used, reserved)), 0) FROM ai_usage WHERE month >= ${MONTH})`;

export type Reserved = { ok: true; id: number } | { ok: false; problem: 'budget' | 'today' };

/**
 * Counts a request against the limit before it is sent, at the most it can cost. The check and the count are one statement,
 * so two requests at once cannot both pass it. Both services share the daily cap.
 */
export async function reserve(model: AiModel, usd: number, now: Date = new Date()): Promise<Reserved> {
  // Nothing that is not a positive amount is counted: it would lower the month's sum.
  if (!Number.isFinite(usd) || usd <= 0) return { ok: false, problem: 'budget' };
  const { monthlyLimitUsd } = await getAiSettings();
  const day = dayOf(now);
  const month = monthOf(now);
  const count = `(SELECT count(*) FROM ai_usage WHERE day >= ${DAY})`;
  return write(async (db) => {
    const { changes, lastInsertRowId } = await db.runAsync(
      `INSERT INTO ai_usage (at, day, month, provider, model, free, reserved, used)
       SELECT ?, ${DAY}, ${MONTH}, ?, ?, 0, ?, NULL
       WHERE ${count} < ? AND ${SPENT} + ? <= ?`,
      [now.toISOString(), day, day, month, month, model.provider, model.id, usd, day, day, PAID_PER_DAY, month, month, usd, monthlyLimitUsd],
    );
    if (changes === 1) return { ok: true, id: lastInsertRowId };
    const today = await db.getFirstAsync<{ n: number }>(`SELECT ${count} AS n`, [day, day]);
    return { ok: false, problem: (today?.n ?? 0) >= PAID_PER_DAY ? 'today' : 'budget' };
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
