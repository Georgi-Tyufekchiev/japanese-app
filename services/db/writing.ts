import type { SQLiteDatabase } from 'expo-sqlite';

import { localDateString } from '@/services/srs/dates';
import { DEFAULT_RETENTION, RETENTION_RANGE, type CardMemory } from '@/services/srs/fsrs';
import {
  boxForStability,
  leitnerDueDate,
  memoryForBox,
  scheduleWriting,
  WRITING_DUE_DATE_SQL,
  type ScheduledWriting,
} from '@/services/srs/writingSchedule';
import { isLeitnerBox, type KanjiSummary, type KanjiSummaryRow, type LeitnerStatus } from '@/types/kanji';
import {
  DAILY_NEW_LIMIT_MAX,
  DEFAULT_WRITING_SETTINGS,
  isWritingSource,
  PRACTICE_ROUND,
  type WritingPracticeResult,
  type WritingQueue,
  type WritingReviewResult,
  type WritingSettings,
  type WritingSource,
} from '@/types/review';

import { getDatabase } from './database';
import { runInTransactionAsync } from './transaction';
import { BROWSE_ORDER, PROGRESS_JOIN, SUMMARY_COLUMNS, toKanjiSummary } from './queries';
import { boolSetting, intSetting, numberSetting, readSettingObject, writeSettingObject } from './settings';

// ---------------------------------------------------------------------------
// Settings (user.db `settings`, JSON values)
// ---------------------------------------------------------------------------

const SETTINGS_KEY = 'writing';

/** Stored settings merged over the defaults; invalid or missing fields fall back to the default. */
export async function getWritingSettings(): Promise<WritingSettings> {
  const stored = await readSettingObject(SETTINGS_KEY);
  return {
    dailyNewLimit: intSetting(stored.dailyNewLimit, 0, DAILY_NEW_LIMIT_MAX, DEFAULT_WRITING_SETTINGS.dailyNewLimit),
    autoAdvance: boolSetting(stored.autoAdvance, DEFAULT_WRITING_SETTINGS.autoAdvance),
    source: isWritingSource(stored.source) ? stored.source : DEFAULT_WRITING_SETTINGS.source,
    strokeFeedback: boolSetting(stored.strokeFeedback, DEFAULT_WRITING_SETTINGS.strokeFeedback),
    retention: numberSetting(stored.retention, ...RETENTION_RANGE, DEFAULT_RETENTION),
  };
}

export async function updateWritingSettings(changes: Partial<WritingSettings>): Promise<WritingSettings> {
  const next = { ...(await getWritingSettings()), ...changes };
  await writeSettingObject(SETTINGS_KEY, next);
  return next;
}

// ---------------------------------------------------------------------------
// Queue
// ---------------------------------------------------------------------------

type SqlParam = string | number | null;

function sourceClause(source: WritingSource): { sql: string; params: SqlParam[] } {
  switch (source.kind) {
    case 'jlpt':
      return { sql: 'k.jlpt = ?', params: [source.level] };
    case 'list':
      return { sql: 'k.id IN (SELECT kanji_id FROM kanji_list_items WHERE list_id = ?)', params: [source.listId] };
    default:
      return { sql: '1', params: [] };
  }
}

/** Kanji whose first writing review happened on `now`'s local day. */
async function countNewToday(now: string): Promise<number> {
  const row = await getDatabase().getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM (
       SELECT MIN(reviewed_at) AS first_review FROM review_log WHERE mode = 'writing' GROUP BY kanji_id
     ) WHERE date(first_review, 'localtime') = date(?, 'localtime')`,
    now,
  );
  return row?.count ?? 0;
}

/**
 * Kanji for a writing session from `source`: everything due today (weakest box first, longest waiting
 * first), then New kanji up to the remaining daily allowance (list order for a list, else N5 -> N1 by
 * frequency).
 */
export async function getWritingQueue(
  source: WritingSource,
  dailyNewLimit: number,
  now: string = new Date().toISOString(),
): Promise<WritingQueue> {
  const db = getDatabase();
  const where = sourceClause(source);
  const newToday = await countNewToday(now);
  const allowance = Math.max(0, dailyNewLimit - newToday);

  const dueRows = await db.getAllAsync<KanjiSummaryRow>(
    `SELECT ${SUMMARY_COLUMNS}
       FROM writing_progress wp
       JOIN kanji k ON k.id = wp.kanji_id
      WHERE ${where.sql} AND ${WRITING_DUE_DATE_SQL} <= date(?, 'localtime')
      ORDER BY wp.box, wp.updated_at, k.id`,
    ...where.params,
    now,
  );

  const fresh = allowance === 0 ? [] : await getNewKanji(source, allowance);

  return { due: dueRows.map(toKanjiSummary), fresh, newToday };
}

/**
 * Never-practised kanji from `source`, in introduction order (list order for a list, else N5 -> N1 by
 * frequency). Also used for "Learn more new kanji" beyond the daily limit.
 */
export async function getNewKanji(source: WritingSource, limit: number): Promise<KanjiSummary[]> {
  const db = getDatabase();
  const where = sourceClause(source);
  const rows =
    source.kind === 'list'
      ? await db.getAllAsync<KanjiSummaryRow>(
          `SELECT ${SUMMARY_COLUMNS}
             FROM kanji_list_items i
             JOIN kanji k ON k.id = i.kanji_id
             ${PROGRESS_JOIN}
            WHERE i.list_id = ? AND wp.kanji_id IS NULL
            ORDER BY i.added_at, i.rowid
            LIMIT ?`,
          source.listId,
          limit,
        )
      : await db.getAllAsync<KanjiSummaryRow>(
          `SELECT ${SUMMARY_COLUMNS}
             FROM kanji k
             ${PROGRESS_JOIN}
            WHERE ${where.sql} AND wp.kanji_id IS NULL
            ORDER BY ${BROWSE_ORDER}
            LIMIT ?`,
          ...where.params,
          limit,
        );
  return rows.map(toKanjiSummary);
}

/**
 * Extra practice once today's reviews are done: started kanji from `source` that are not due (weakest
 * first), and for a list also its kanji not started yet. Kanji in `excludeIds` (already practised this
 * session) are skipped, so each "Practice more" round brings new ones.
 */
export async function getWritingPracticeQueue(
  source: WritingSource,
  excludeIds: number[],
  limit: number = PRACTICE_ROUND,
  now: string = new Date().toISOString(),
): Promise<KanjiSummary[]> {
  const where = sourceClause(source);
  const isList = source.kind === 'list';
  const rows = await getDatabase().getAllAsync<KanjiSummaryRow>(
    `SELECT ${SUMMARY_COLUMNS}
       FROM kanji k
       ${PROGRESS_JOIN}
       ${isList ? 'LEFT JOIN kanji_list_items i ON i.kanji_id = k.id AND i.list_id = ?' : ''}
      WHERE ${where.sql}
        AND k.id NOT IN (SELECT value FROM json_each(?))
        AND (${isList ? 'wp.kanji_id IS NULL OR ' : ''}${WRITING_DUE_DATE_SQL} > date(?, 'localtime'))
      ORDER BY wp.kanji_id IS NULL, wp.box, wp.updated_at, ${isList ? 'i.added_at, i.rowid, ' : ''}k.id
      LIMIT ?`,
    ...(isList ? [source.listId] : []),
    ...where.params,
    JSON.stringify(excludeIds),
    now,
    limit,
  );
  return rows.map(toKanjiSummary);
}

/**
 * Grades a practice kanji. Not a review: nothing is logged and a pass never moves a kanji up, so practice
 * can't skip scheduled reviews. A New kanji starts in Box 1 either way (it has been practised, so it joins
 * the reviews from tomorrow; not counted against the daily new limit). A miss on a started kanji sends it
 * back to Box 1 and makes its flashcard due today, as a failed review does.
 */
export async function recordWritingPractice(
  kanjiId: number,
  passed: boolean,
  now: string = new Date().toISOString(),
): Promise<WritingPracticeResult> {
  const { retention } = await getWritingSettings();
  return runInTransactionAsync(getDatabase(), async (txn) => {
    const { from, memory } = await readProgress(txn, kanjiId);
    if (from !== null && passed) return { from, to: from };
    const next = memoryForBox(1, new Date(now), memory, retention);
    await saveProgress(txn, kanjiId, next, now);
    if (from !== null) {
      const today = localDateString(new Date(now));
      await txn.runAsync(
        "UPDATE srs_cards SET due_date = ? WHERE kind = 'kanji' AND ref_id = ? AND due_date > ?",
        today,
        kanjiId,
        today,
      );
    }
    return { from, to: 1, interval: next.interval };
  });
}

/** Number of practised kanji due today, across everything. */
export async function getWritingDueCount(now: string = new Date().toISOString()): Promise<number> {
  const row = await getDatabase().getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count
       FROM writing_progress wp
       JOIN kanji k ON k.id = wp.kanji_id
      WHERE ${WRITING_DUE_DATE_SQL} <= date(?, 'localtime')`,
    now,
  );
  return row?.count ?? 0;
}

// ---------------------------------------------------------------------------
// Grading
// ---------------------------------------------------------------------------

/**
 * Records a self-graded writing review: FSRS updates the kanji's memory (pass = Good, Hard with a hint,
 * fail = Again; a fail is due again tomorrow), its box follows the new stability, and the review is
 * appended to review_log. A failure also makes the kanji's flashcard due today.
 */
export async function recordWritingReview(
  kanjiId: number,
  passed: boolean,
  options: { durationMs?: number | null; hintUsed?: boolean; now?: string } = {},
): Promise<WritingReviewResult> {
  const now = options.now ?? new Date().toISOString();
  const { retention } = await getWritingSettings();
  let result: WritingReviewResult | null = null;
  await runInTransactionAsync(getDatabase(), async (txn) => {
    const exists = await txn.getFirstAsync<{ id: number }>('SELECT id FROM kanji WHERE id = ?', kanjiId);
    if (!exists) throw new Error(`No kanji with id ${kanjiId}`);
    const { from, memory } = await readProgress(txn, kanjiId);
    const next = scheduleWriting(memory, passed, options.hintUsed ?? false, new Date(now), retention);
    await saveProgress(txn, kanjiId, next, now);
    await txn.runAsync(
      `INSERT INTO review_log (kanji_id, mode, grade, reviewed_at, duration_ms, hint_used)
       VALUES (?, 'writing', ?, ?, ?, ?)`,
      kanjiId,
      passed ? 1 : 0,
      now,
      options.durationMs ?? null,
      options.hintUsed ? 1 : 0,
    );
    if (!passed) {
      // A writing failure brings the kanji's flashcard forward to today (if it was due later).
      const today = localDateString(new Date(now));
      await txn.runAsync(
        "UPDATE srs_cards SET due_date = ? WHERE kind = 'kanji' AND ref_id = ? AND due_date > ?",
        today,
        kanjiId,
        today,
      );
    }
    result = { from, to: next.box, interval: next.interval };
  });
  if (!result) throw new Error('Review was not recorded.');
  return result;
}

// ---------------------------------------------------------------------------
// FSRS memory per kanji
// ---------------------------------------------------------------------------

/** The database inside a transaction (runInTransactionAsync passes the same connection). */
type Txn = SQLiteDatabase;

interface ProgressRow {
  box: number;
  stability: number | null;
  difficulty: number | null;
  state: number | null;
  reps: number;
  lapses: number;
  last_review: string | null;
  updated_at: string;
  due_date: string | null;
}

function memoryOf(row: ProgressRow): CardMemory | null {
  if (row.stability === null || row.difficulty === null || row.state === null || !row.last_review) return null;
  return {
    stability: row.stability,
    difficulty: row.difficulty,
    state: row.state,
    reps: row.reps,
    lapses: row.lapses,
    lastReview: row.last_review,
  };
}

async function readProgress(txn: Txn, kanjiId: number): Promise<{ from: LeitnerStatus; memory: CardMemory | null }> {
  const row = await txn.getFirstAsync<ProgressRow>('SELECT * FROM writing_progress WHERE kanji_id = ?', kanjiId);
  return { from: row && isLeitnerBox(row.box) ? row.box : null, memory: row ? memoryOf(row) : null };
}

async function saveProgress(txn: Txn, kanjiId: number, next: ScheduledWriting, now: string): Promise<void> {
  await txn.runAsync(
    `INSERT INTO writing_progress
       (kanji_id, box, updated_at, stability, difficulty, state, reps, lapses, last_review, due_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (kanji_id) DO UPDATE SET
       box = excluded.box, updated_at = excluded.updated_at, stability = excluded.stability,
       difficulty = excluded.difficulty, state = excluded.state, reps = excluded.reps, lapses = excluded.lapses,
       last_review = excluded.last_review, due_date = excluded.due_date`,
    kanjiId,
    next.box,
    now,
    next.memory.stability,
    next.memory.difficulty,
    next.memory.state,
    next.memory.reps,
    next.memory.lapses,
    next.memory.lastReview,
    next.dueDate,
  );
}

/**
 * Puts a kanji in a box by hand (kanji page), or back to New (never practised) with `null`; also used for
 * drill misses (box 1). Not a review, so nothing is written to review_log: the kanji gets a memory typical
 * of that box, keeping what FSRS knew about its difficulty.
 */
export async function setLeitnerStatus(kanjiId: number, status: LeitnerStatus): Promise<void> {
  if (status !== null && !isLeitnerBox(status)) throw new RangeError(`Invalid Leitner box: ${String(status)}`);
  const db = getDatabase();
  const exists = await db.getFirstAsync<{ id: number }>('SELECT id FROM kanji WHERE id = ?', kanjiId);
  if (!exists) throw new Error(`No kanji with id ${kanjiId}`);
  if (status === null) {
    await db.runAsync('DELETE FROM writing_progress WHERE kanji_id = ?', kanjiId);
    return;
  }
  const { retention } = await getWritingSettings();
  const now = new Date();
  await runInTransactionAsync(db, async (txn) => {
    const { memory } = await readProgress(txn, kanjiId);
    await saveProgress(txn, kanjiId, memoryForBox(status, now, memory, retention), now.toISOString());
  });
}

export async function updateLeitnerBox(kanjiId: number, box: number): Promise<void> {
  if (!isLeitnerBox(box)) throw new RangeError(`Invalid Leitner box: ${box}`);
  await setLeitnerStatus(kanjiId, box);
}

/**
 * Gives every started kanji without an FSRS memory one, by replaying its logged writing reviews (kanji from
 * before FSRS, or restored from an older backup). Changes made after the last review (a manual box, a
 * practice or drill miss) win: a lower box than the replay is kept, and so is an earlier due date. A kanji
 * with no logged review gets a memory typical of its box. Run after opening the database and after a
 * restore; does nothing once every kanji has a memory.
 */
export async function rebuildWritingMemory(): Promise<number> {
  const db = getDatabase();
  const rows = await db.getAllAsync<ProgressRow & { kanji_id: number }>(
    'SELECT * FROM writing_progress WHERE stability IS NULL',
  );
  if (rows.length === 0) return 0;
  const { retention } = await getWritingSettings();
  await runInTransactionAsync(db, async (txn) => {
    for (const row of rows) {
      if (!isLeitnerBox(row.box)) continue;
      const reviews = await txn.getAllAsync<{ grade: number; reviewed_at: string; hint_used: number }>(
        `SELECT grade, reviewed_at, hint_used FROM review_log
          WHERE mode = 'writing' AND kanji_id = ? ORDER BY reviewed_at, id`,
        row.kanji_id,
      );
      let next: ScheduledWriting | null = null;
      for (const review of reviews) {
        const at = new Date(review.reviewed_at);
        next = scheduleWriting(next?.memory ?? null, review.grade > 0, review.hint_used > 0, at, retention);
      }
      if (!next || next.box > row.box) {
        next = memoryForBox(row.box, new Date(row.updated_at), next?.memory ?? null, retention);
      }
      const oldDue = leitnerDueDate(row.box, row.updated_at);
      const dueDate = next.dueDate < oldDue ? next.dueDate : oldDue;
      await saveProgress(txn, row.kanji_id, { ...next, box: boxForStability(next.memory.stability), dueDate }, row.updated_at);
    }
  });
  return rows.length;
}
