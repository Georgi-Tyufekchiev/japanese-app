import type { Database } from './dbTypes';

import { addLocalDays, inLocalDay, localDateString } from '@/services/srs/dates';
import { DEFAULT_RETENTION, RETENTION_RANGE, retrievability, type CardMemory, type SchedulerOptions } from '@/services/srs/fsrs';
import {
  boxForStability,
  leitnerDueDate,
  memoryForBox,
  scheduleWriting,
  WRITING_DUE_DATE_SQL,
  writingLogGrade,
  writingLoggedHard,
  type ScheduledWriting,
} from '@/services/srs/writingSchedule';
import { isLeitnerBox, literalFromKanjiId, type KanjiSummary, type KanjiSummaryRow, type LeitnerBox, type LeitnerStatus } from '@/types/kanji';
import {
  DAILY_NEW_LIMIT_MAX,
  DEFAULT_WRITING_SETTINGS,
  MAX_REVIEWS_PER_DAY_MAX,
  newUnderBacklog,
  PRACTICE_ROUND,
  RELEARN_PER_DAY_MAX,
  type WritingPracticeResult,
  type WritingQueue,
  type WritingReviewResult,
  type WritingUndo,
  type WritingSettings,
  type PriorityListIds,
  type WritingSource,
  type WritingSourceSetting,
  writingSourceSetting,
} from '@/types/review';
import { usableWritingSource, type NamedList } from '@/utils/listRefs';
import { chooseWritingDue } from '@/utils/writingPile';

import { updateRowsInBulk } from './bulkUpdate';
import { getDatabase } from './connection';
import { parametersFor } from './fsrsParameters';
import { markMemoriesToReplay } from './memoryReplay';
import { getLessonKanjiLiterals } from './lesson';
import { getNamedLists, getPriorityListIds, inPriorityKanjiSql } from './practiceSource';
import { recordDeletion, writingResetAtSql } from './tombstones';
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
    source: writingSourceSetting(stored.source) ?? DEFAULT_WRITING_SETTINGS.source,
    strokeFeedback: boolSetting(stored.strokeFeedback, DEFAULT_WRITING_SETTINGS.strokeFeedback),
    retention: numberSetting(stored.retention, ...RETENTION_RANGE, DEFAULT_RETENTION),
    maxReviewsPerDay: intSetting(stored.maxReviewsPerDay, 0, MAX_REVIEWS_PER_DAY_MAX, DEFAULT_WRITING_SETTINGS.maxReviewsPerDay),
    relearnPerDay: intSetting(stored.relearnPerDay, 0, RELEARN_PER_DAY_MAX, DEFAULT_WRITING_SETTINGS.relearnPerDay),
    newWhenBacklog: boolSetting(stored.newWhenBacklog, DEFAULT_WRITING_SETTINGS.newWhenBacklog),
  };
}

export async function updateWritingSettings(changes: Partial<WritingSettings>): Promise<WritingSettings> {
  const next = { ...(await getWritingSettings()), ...changes };
  await writeSettingObject(SETTINGS_KEY, next);
  return next;
}

/**
 * The writing source (the stored one, or a route's `list:ID`) as it can be used now: a list resolved to this
 * device's id, and a list that is gone (deleted, renamed elsewhere, an old id no longer here) is all kanji. Today,
 * the Review tab, the session and the widgets all count from what this gives (`usableWritingSource` with lists the
 * caller has read already: no statement).
 */
export async function getUsableWritingSource(
  source: WritingSourceSetting | WritingSource,
  lists?: readonly NamedList[],
): Promise<WritingSource> {
  if (source.kind !== 'list') return source;
  return usableWritingSource(source, lists ?? (await getNamedLists()));
}

// ---------------------------------------------------------------------------
// Queue
// ---------------------------------------------------------------------------

type SqlParam = string | number | null;

async function sourceClause(source: WritingSource): Promise<{ sql: string; params: SqlParam[] }> {
  switch (source.kind) {
    case 'jlpt':
      return { sql: 'k.jlpt = ?', params: [source.level] };
    case 'list':
      return { sql: 'k.id IN (SELECT kanji_id FROM kanji_list_items WHERE list_id = ?)', params: [source.listId] };
    case 'lesson':
      // The page lists the kanji of the lesson's words that the learner has started, and so does this (19 Nov 2026).
      return {
        sql: 'k.literal IN (SELECT value FROM json_each(?)) AND k.id IN (SELECT kanji_id FROM writing_progress)',
        params: [JSON.stringify(await getLessonKanjiLiterals(source.lesson))],
      };
    default:
      return { sql: '1', params: [] };
  }
}

/**
 * SQL: each kanji written in a graded review on `day`, with whether that made it new today (`is_new`): its first
 * writing review since it was last sent back to New was today, and it was not put in a box by hand before that (a
 * kanji with a memory given by hand, `manual_memory`, was started then; its first review is a review). The new-kanji
 * allowance counts the new ones, the daily review limit the others, so every kanji counts once. `failed_today`: a
 * graded Fail on `day`, what the daily relearning limit counts.
 */
function writtenTodaySql(day: string): string {
  return `SELECT ${inLocalDay('first_review', day)}
                 AND (manual_at IS NULL OR manual_at <= reset_at OR manual_at >= first_review) AS is_new,
                 failed_today
            FROM (SELECT r.kanji_id, MIN(r.reviewed_at) AS first_review,
                         MAX(r.practice = 0 AND ${inLocalDay('r.reviewed_at', day)}) AS graded_today,
                         MAX(r.practice = 0 AND r.grade = 0 AND ${inLocalDay('r.reviewed_at', day)}) AS failed_today,
                         ${writingResetAtSql('r.kanji_id')} AS reset_at,
                         (SELECT json_extract(wp.manual_memory, '$.lastReview') FROM writing_progress wp
                           WHERE wp.kanji_id = r.kanji_id AND json_valid(wp.manual_memory)) AS manual_at
                    FROM review_log r
                   WHERE r.mode = 'writing' AND r.reviewed_at > ${writingResetAtSql('r.kanji_id')}
                   GROUP BY r.kanji_id)
           WHERE graded_today = 1`;
}

/**
 * SQL: the kanji (an id expression) was rated in `mode` on `day`, practice included: its writing and its flashcard are
 * siblings, never asked the same day (here the writing waits; `notWrittenToday` holds back the card).
 */
function ratedTodaySql(mode: 'writing' | 'flashcard', kanjiId: string, day: string): string {
  return `EXISTS (SELECT 1 FROM review_log s WHERE s.mode = '${mode}' AND s.kanji_id = ${kanjiId}
                    AND ${inLocalDay('s.reviewed_at', day)})`;
}

/** What a writing queue counts of `now`'s local day (`writingDayCounts`). */
export interface WritingDayCounts {
  /**
   * Kanji started today in a graded review (a kanji started in practice doesn't use the daily allowance, nor one put
   * in a box by hand). A kanji sent back to New starts again: its reviews from before don't count.
   */
  newToday: number;
  /** Kanji (not new today) written today in a graded review: what the daily review limit counts. A kanji put in a box
   * by hand counts here from its first review. */
  reviewedToday: number;
  /** Kanji (not new today) failed today in a graded review: what the daily relearning limit counts. */
  forgottenToday: number;
}

/** The day's writing counts in one statement; queues for the same moment can share them (`getWritingQueue`'s `known`). */
export async function writingDayCounts(now: string = new Date().toISOString()): Promise<WritingDayCounts> {
  const row = await getDatabase().getFirstAsync<{ fresh: number | null; reviewed: number | null; forgotten: number | null }>(
    `SELECT SUM(CASE WHEN is_new THEN 1 ELSE 0 END) AS fresh, SUM(CASE WHEN NOT is_new THEN 1 ELSE 0 END) AS reviewed,
            SUM(CASE WHEN failed_today AND NOT is_new THEN 1 ELSE 0 END) AS forgotten
       FROM (${writtenTodaySql(localDateString(new Date(now)))})`,
  );
  return { newToday: row?.fresh ?? 0, reviewedToday: row?.reviewed ?? 0, forgottenToday: row?.forgotten ?? 0 };
}

/**
 * Kanji for a writing session from `source`: everything due today (the learner's lists' kanji first, then the ones
 * most likely forgotten, by FSRS's predicted recall; with a daily review limit the limit takes the most likely
 * forgotten and the lists lead among those, the rest wait), then New kanji up to the remaining daily allowance (fewer under a backlog, `newUnderBacklog`; list order for a list, else the lists' kanji
 * first, then N5 -> N1 by frequency). With more late kanji than may be relearned today it is a pile, served the
 * other way round (`chooseWritingDue`). A kanji whose flashcard was rated today waits for tomorrow and is not counted
 * as `waiting` (the card has just shown its answer).
 */
export async function getWritingQueue(
  source: WritingSource,
  dailyNewLimit: number,
  now: string = new Date().toISOString(),
  known: {
    settings?: WritingSettings;
    parameters?: number[] | null;
    priorityListIds?: PriorityListIds;
    /** The day's counts when the caller has them (`writingDayCounts` for the same `now`). */
    dayCounts?: Promise<WritingDayCounts>;
  } = {},
): Promise<WritingQueue> {
  const db = getDatabase();
  const where = await sourceClause(source);
  const [{ newToday, reviewedToday, forgottenToday }, settings, lists] = await Promise.all([
    known.dayCounts ?? writingDayCounts(now),
    known.settings ?? getWritingSettings(),
    known.priorityListIds ?? getPriorityListIds(),
  ]);
  let allowance = Math.max(0, dailyNewLimit - newToday);

  const dueRows = await db.getAllAsync<KanjiSummaryRow & MemoryColumns & { in_list: number; late: number }>(
    `SELECT ${SUMMARY_COLUMNS}, ${MEMORY_COLUMNS}, ${inPriorityKanjiSql('k.id', lists)} AS in_list,
            ${WRITING_DUE_DATE_SQL} < date(?, 'localtime') AS late
       FROM writing_progress wp
       JOIN kanji k ON k.id = wp.kanji_id
      WHERE ${where.sql} AND ${WRITING_DUE_DATE_SQL} <= date(?, 'localtime')
        AND NOT ${ratedTodaySql('flashcard', 'k.id', localDateString(new Date(now)))}
      ORDER BY wp.box, wp.updated_at, k.id`,
    now,
    ...where.params,
    now,
  );
  const scheduling =
    known.settings && known.parameters !== undefined
      ? { retention: known.settings.retention, parameters: known.parameters }
      : await writingScheduling();
  const chosen = chooseWritingDue(
    dueRows.map((row) => ({
      row,
      recall: retrievability(memoryOf(row), new Date(now), scheduling),
      inList: row.in_list > 0,
      late: row.late > 0,
    })),
    {
      relearnPerDay: settings.relearnPerDay,
      forgottenToday,
      room: settings.maxReviewsPerDay > 0 ? Math.max(0, settings.maxReviewsPerDay - reviewedToday) : Infinity,
      newWhenBacklog: settings.newWhenBacklog,
    },
  );
  const due = chosen.due.map(({ row }) => toKanjiSummary(row));
  if (!chosen.newAllowed) allowance = 0;
  else if (settings.newWhenBacklog) allowance = newUnderBacklog(allowance, dueRows.length, dailyNewLimit);

  const fresh = allowance === 0 ? [] : await getNewKanji(source, allowance, where, lists);

  return { due, fresh, newToday, waiting: dueRows.length - due.length, forgetsLeft: chosen.forgetsLeft };
}

/**
 * Never-practised kanji from `source`, in introduction order (list order for a list, else the kanji of the
 * learner's lists first, then N5 -> N1 by frequency). Also used for "Learn more new kanji" beyond the daily limit.
 */
export async function getNewKanji(
  source: WritingSource,
  limit: number,
  /** The source's clause when the caller has built it already (a lesson's takes a statement). */
  clause?: { sql: string; params: SqlParam[] },
  /** The lists taken first when the caller has read them already. */
  priority?: PriorityListIds,
): Promise<KanjiSummary[]> {
  const db = getDatabase();
  const where = clause ?? (await sourceClause(source));
  const lists = source.kind === 'list' ? [] : (priority ?? (await getPriorityListIds()));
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
            ORDER BY ${inPriorityKanjiSql('k.id', lists)} DESC, ${BROWSE_ORDER}
            LIMIT ?`,
          ...where.params,
          limit,
        );
  return rows.map(toKanjiSummary);
}

/** What a writing practice round takes from: the join and condition (on `k` and `wp`) and their parameters. */
async function writingPracticeFrom(source: WritingSource, excludeIds: number[], now: string) {
  const where = await sourceClause(source);
  const isList = source.kind === 'list';
  // A list is practised whole: its kanji that are not started yet come too (a lesson's are all started).
  const withNew = isList;
  // One written today has just been asked: left out, or in a list (practised whole) taken last.
  const writtenToday = ratedTodaySql('writing', 'k.id', localDateString(new Date(now)));
  return {
    isList,
    writtenToday,
    sql: `FROM kanji k
       ${PROGRESS_JOIN}
       ${isList ? 'LEFT JOIN kanji_list_items i ON i.kanji_id = k.id AND i.list_id = ?' : ''}
      WHERE ${where.sql}
        AND k.id NOT IN (SELECT value FROM json_each(?))
        AND (${withNew ? 'wp.kanji_id IS NULL OR ' : ''}${WRITING_DUE_DATE_SQL} > date(?, 'localtime'))
        ${isList ? '' : `AND NOT ${writtenToday}`}`,
    params: [...(isList ? [source.listId] : []), ...where.params, JSON.stringify(excludeIds), now],
  };
}

/**
 * Extra practice once today's reviews are done: started kanji from `source` that are not due (the lists' kanji
 * first, `priorityLists`, then the weakest), and for a list also its kanji not started yet. A kanji written today is left
 * out (a list's come last). Kanji in `excludeIds` (already practised this
 * session) are skipped, so each "Practice more" round brings new ones.
 */
export async function getWritingPracticeQueue(
  source: WritingSource,
  excludeIds: number[],
  limit: number = PRACTICE_ROUND,
  now: string = new Date().toISOString(),
): Promise<KanjiSummary[]> {
  const from = await writingPracticeFrom(source, excludeIds, now);
  const lists = from.isList ? [] : await getPriorityListIds();
  const rows = await getDatabase().getAllAsync<KanjiSummaryRow>(
    `SELECT ${SUMMARY_COLUMNS}
       ${from.sql}
      ORDER BY ${from.isList ? `${from.writtenToday}, ` : ''}wp.kanji_id IS NULL, ${from.isList ? '' : `${inPriorityKanjiSql('k.id', lists)} DESC, `}wp.box, wp.updated_at, ${from.isList ? 'i.added_at, i.rowid, ' : ''}k.id
      LIMIT ?`,
    ...from.params,
    limit,
  );
  return rows.map(toKanjiSummary);
}

/** How many kanji `getWritingPracticeQueue` has to give, so a round is never offered or promised past that. */
export async function countWritingPractice(
  source: WritingSource,
  excludeIds: number[] = [],
  now: string = new Date().toISOString(),
): Promise<number> {
  const from = await writingPracticeFrom(source, excludeIds, now);
  const row = await getDatabase().getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n ${from.sql}`, ...from.params);
  return row?.n ?? 0;
}

/**
 * Grades a practice kanji: a real writing review, logged as practice. FSRS credits an early pass only a
 * little (practice can't skip far ahead) and a miss is a real lapse. A New kanji is started by it, without
 * using the daily allowance.
 */
export async function recordWritingPractice(
  kanjiId: number,
  passed: boolean,
  now: string = new Date().toISOString(),
  hintUsed = false,
  slip = false,
): Promise<WritingPracticeResult> {
  return recordWritingReview(kanjiId, passed, { now, hintUsed, slip, practice: true });
}

/** A kanji's writing box (1-5), or null when it has no writing_progress row yet ("New"). */
export async function getWritingBox(kanjiId: number): Promise<LeitnerBox | null> {
  const row = await getDatabase().getFirstAsync<{ box: number }>(
    'SELECT box FROM writing_progress WHERE kanji_id = ?',
    kanjiId,
  );
  return row && isLeitnerBox(row.box) ? row.box : null;
}

// ---------------------------------------------------------------------------
// Grading
// ---------------------------------------------------------------------------

/**
 * Records a self-graded writing review: FSRS updates the kanji's memory (pass = Good, Hard with a hint or a
 * slip, fail = Again; a fail is due again tomorrow), its box follows the new stability, and the review is
 * appended to review_log. A failure also brings the kanji's flashcard forward to tomorrow.
 */
export async function recordWritingReview(
  kanjiId: number,
  passed: boolean,
  options: { durationMs?: number | null; hintUsed?: boolean; slip?: boolean; now?: string; practice?: boolean } = {},
): Promise<WritingReviewResult> {
  const now = options.now ?? new Date().toISOString();
  const scheduling = { ...(await writingScheduling()), seed: writingSeed(kanjiId) };
  let result: WritingReviewResult | null = null;
  await runInTransactionAsync(getDatabase(), async (txn) => {
    const exists = await txn.getFirstAsync<{ id: number }>('SELECT id FROM kanji WHERE id = ?', kanjiId);
    if (!exists) throw new Error(`No kanji with id ${kanjiId}`);
    const { from, memory } = await readProgress(txn, kanjiId);
    const before = await txn.getFirstAsync<NonNullable<WritingUndo['before']>>(
      `SELECT ${PROGRESS_UNDO_COLUMNS.join(', ')} FROM writing_progress WHERE kanji_id = ?`,
      kanjiId,
    );
    const grade = writingLogGrade(passed, options.slip ?? false);
    const next = scheduleWriting(memory, passed, writingLoggedHard(grade, options.hintUsed ?? false), new Date(now), scheduling);
    await saveProgress(txn, kanjiId, next, now);
    const log = await txn.runAsync(
      `INSERT INTO review_log (kanji_id, mode, grade, reviewed_at, duration_ms, hint_used, practice)
       VALUES (?, 'writing', ?, ?, ?, ?, ?)`,
      kanjiId,
      grade,
      now,
      options.durationMs ?? null,
      options.hintUsed ? 1 : 0,
      options.practice ? 1 : 0,
    );
    let cardDueBefore: string | null = null;
    if (!passed) {
      // A writing failure brings the kanji's flashcard forward to tomorrow, if it was due later (not today:
      // the review has just shown its readings and meaning, so it is buried until tomorrow anyway).
      const tomorrow = addLocalDays(new Date(now), 1);
      const card = await txn.getFirstAsync<{ due_date: string }>(
        "SELECT due_date FROM srs_cards WHERE kind = 'kanji' AND ref_id = ? AND due_date > ?",
        kanjiId,
        tomorrow,
      );
      cardDueBefore = card?.due_date ?? null;
      await txn.runAsync(
        "UPDATE srs_cards SET due_date = ? WHERE kind = 'kanji' AND ref_id = ? AND due_date > ?",
        tomorrow,
        kanjiId,
        tomorrow,
      );
    }
    result = { from, to: next.box, interval: next.interval, undo: { kanjiId, logId: log.lastInsertRowId, before, cardDueBefore } };
  });
  if (!result) throw new Error('Review was not recorded.');
  return result;
}

/** What a writing review changes in a kanji's progress row, kept as it was so the review can be taken back. */
const PROGRESS_UNDO_COLUMNS = [
  'box',
  'updated_at',
  'stability',
  'difficulty',
  'state',
  'reps',
  'lapses',
  'last_review',
  'due_date',
] as const;

/**
 * Takes a writing review back (Onigi Reader's Undo): its review_log row is deleted, the kanji's progress is as it
 * was (or the kanji is New again, with a tombstone, if that review started it) and a flashcard a failure brought
 * forward gets its due date back. Only for the review just made.
 */
export async function undoWritingReview(undo: WritingUndo): Promise<void> {
  await runInTransactionAsync(getDatabase(), async (txn) => {
    await txn.runAsync("DELETE FROM review_log WHERE id = ? AND mode = 'writing'", undo.logId);
    const { before } = undo;
    if (!before) {
      await txn.runAsync('DELETE FROM writing_progress WHERE kanji_id = ?', undo.kanjiId);
      await recordDeletion(txn, 'writing', literalFromKanjiId(undo.kanjiId));
    } else {
      await txn.runAsync(
        `UPDATE writing_progress SET ${PROGRESS_UNDO_COLUMNS.map((c) => `${c} = ?`).join(', ')} WHERE kanji_id = ?`,
        ...PROGRESS_UNDO_COLUMNS.map((c) => before[c]),
        undo.kanjiId,
      );
    }
    if (undo.cardDueBefore)
      await txn.runAsync("UPDATE srs_cards SET due_date = ? WHERE kind = 'kanji' AND ref_id = ?", undo.cardDueBefore, undo.kanjiId);
  });
}

// ---------------------------------------------------------------------------
// FSRS memory per kanji
// ---------------------------------------------------------------------------

/** The database inside a transaction (runInTransactionAsync passes the same connection). */
type Txn = Database;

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
  /** The memory last given by hand (JSON CardMemory, lastReview = when), or null. */
  manual_memory: string | null;
}

/** The memory a kanji was last given by hand, from its `manual_memory` column; null if none (or unreadable). */
export function manualMemoryOf(json: string | null): CardMemory | null {
  try {
    const m = JSON.parse(json ?? 'null') as Partial<CardMemory> | null;
    if (!m || typeof m !== 'object') return null;
    const { stability, difficulty, state, reps, lapses, lastReview } = m;
    if ([stability, difficulty, state, reps, lapses].some((n) => typeof n !== 'number') || typeof lastReview !== 'string') return null;
    return { stability: stability!, difficulty: difficulty!, state: state!, reps: reps!, lapses: lapses!, lastReview };
  } catch {
    return null;
  }
}

/** How writing reviews are scheduled: the desired retention and the (optimized or default) parameters. */
export async function writingScheduling(): Promise<SchedulerOptions> {
  const [settings, parameters] = await Promise.all([getWritingSettings(), parametersFor('writing')]);
  return { retention: settings.retention, parameters };
}

/** The fuzz seed of a kanji's writing. */
function writingSeed(kanjiId: number): string {
  return `writing:${kanjiId}`;
}

/** writing_progress memory columns, for queries that sort by predicted recall (alias `wp`). */
const MEMORY_COLUMNS = 'wp.stability, wp.difficulty, wp.state, wp.reps, wp.lapses, wp.last_review';
type MemoryColumns = Pick<ProgressRow, 'stability' | 'difficulty' | 'state' | 'reps' | 'lapses' | 'last_review'>;

function memoryOf(row: MemoryColumns): CardMemory | null {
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
 * Compounds drill misses (box 1). Not a review, so nothing is written to review_log: the kanji gets a memory typical
 * of that box, keeping what FSRS knew about its difficulty. That memory is kept (`manual_memory`) as where a replay
 * of the log starts, and back to New leaves a tombstone that replays start after.
 */
export async function setLeitnerStatus(kanjiId: number, status: LeitnerStatus): Promise<void> {
  if (status !== null && !isLeitnerBox(status)) throw new RangeError(`Invalid Leitner box: ${String(status)}`);
  const db = getDatabase();
  const exists = await db.getFirstAsync<{ id: number }>('SELECT id FROM kanji WHERE id = ?', kanjiId);
  if (!exists) throw new Error(`No kanji with id ${kanjiId}`);
  if (status === null) {
    // Back to New: a sync mustn't bring the other device's progress back. The delete and its tombstone commit
    // together, queued behind a sync's own transaction.
    await runInTransactionAsync(db, async (txn) => {
      const { changes } = await txn.runAsync('DELETE FROM writing_progress WHERE kanji_id = ?', kanjiId);
      if (changes > 0) await recordDeletion(txn, 'writing', literalFromKanjiId(kanjiId));
    });
    return;
  }
  const scheduling = await writingScheduling();
  await runInTransactionAsync(db, (txn) => putInBox(txn, kanjiId, status, scheduling));
}

async function putInBox(txn: Txn, kanjiId: number, box: LeitnerBox, scheduling: SchedulerOptions): Promise<void> {
  const now = new Date();
  const { memory } = await readProgress(txn, kanjiId);
  const next = memoryForBox(box, now, memory, scheduling);
  await saveProgress(txn, kanjiId, next, now.toISOString());
  await txn.runAsync('UPDATE writing_progress SET manual_memory = ? WHERE kanji_id = ?', JSON.stringify(next.memory), kanjiId);
}

/**
 * `setLeitnerStatus` to a box (of a kanji that exists) inside a transaction the caller runs. Get `scheduling`
 * (`writingScheduling`) before it.
 */
export const setLeitnerBoxIn = putInBox;

export async function updateLeitnerBox(kanjiId: number, box: number): Promise<void> {
  if (!isLeitnerBox(box)) throw new RangeError(`Invalid Leitner box: ${box}`);
  await setLeitnerStatus(kanjiId, box);
}

/** A writing review as the replays read it. */
interface WritingLogRow {
  grade: number;
  reviewed_at: string;
  hint_used: number;
}

/** Fewer kanji than this read their own log (one query each); more read the whole writing log once. */
const BULK_LOG_FROM = 25;

/**
 * Every kanji's logged writing reviews, oldest first (`reviewed_at, id`), keyed by kanji id: the bulk twin of the
 * per-kanji query the replays used to run (docs/db-performance.md D3; the two are tested against each other). With
 * `kanjiIds`, only those kanji (a kanji with no review has no entry).
 */
export async function loggedWritingReviews(
  db: Pick<Database, 'getAllAsync'>,
  kanjiIds?: readonly number[],
): Promise<Map<number, WritingLogRow[]>> {
  const byKanji = new Map<number, WritingLogRow[]>();
  if (kanjiIds && kanjiIds.length < BULK_LOG_FROM) {
    for (const id of kanjiIds) {
      const rows = await db.getAllAsync<WritingLogRow>(
        "SELECT grade, reviewed_at, hint_used FROM review_log WHERE mode = 'writing' AND kanji_id = ? ORDER BY reviewed_at, id",
        id,
      );
      if (rows.length > 0) byKanji.set(id, rows);
    }
    return byKanji;
  }
  const rows = await db.getAllAsync<WritingLogRow & { kanji_id: number }>(
    "SELECT kanji_id, grade, reviewed_at, hint_used FROM review_log WHERE mode = 'writing' ORDER BY reviewed_at, id",
  );
  for (const { kanji_id, grade, reviewed_at, hint_used } of rows) {
    const list = byKanji.get(kanji_id);
    const review = { grade, reviewed_at, hint_used };
    if (list) list.push(review);
    else byKanji.set(kanji_id, [review]);
  }
  return byKanji;
}

/** `loggedWritingReviews` for the given kanji in one statement however few they are (a sync's replay, `replayWritingIn`). */
async function loggedWritingReviewsOf(db: Pick<Database, 'getAllAsync'>, kanjiIds: readonly number[]): Promise<Map<number, WritingLogRow[]>> {
  const rows = await db.getAllAsync<WritingLogRow & { kanji_id: number }>(
    `SELECT kanji_id, grade, reviewed_at, hint_used FROM review_log
      WHERE mode = 'writing' AND kanji_id IN (SELECT value FROM json_each(?)) ORDER BY reviewed_at, id`,
    JSON.stringify(kanjiIds),
  );
  const byKanji = new Map<number, WritingLogRow[]>();
  for (const { kanji_id, grade, reviewed_at, hint_used } of rows) {
    const list = byKanji.get(kanji_id);
    const review = { grade, reviewed_at, hint_used };
    if (list) list.push(review);
    else byKanji.set(kanji_id, [review]);
  }
  return byKanji;
}

/** What `saveProgress` writes to a kanji that has a row, for many at once: `[kanji id, next, updated_at]`. */
async function saveProgressInBulk(txn: Txn, saves: readonly [number, ScheduledWriting, string][]): Promise<void> {
  await updateRowsInBulk(
    txn,
    'writing_progress',
    'kanji_id',
    ['box', 'updated_at', 'stability', 'difficulty', 'state', 'reps', 'lapses', 'last_review', 'due_date'],
    saves.map(([kanjiId, next, now]) => [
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
    ]),
  );
}

/** Puts several kanji in a box at once (the Kanji tab's Select mode); `null` sends them back to New. */
export async function setLeitnerStatusMany(kanjiIds: readonly number[], status: LeitnerStatus): Promise<void> {
  for (const kanjiId of new Set(kanjiIds)) await setLeitnerStatus(kanjiId, status);
}

/**
 * A kanji's writing memory replayed from its logged reviews, as the device worked it out: from the memory last
 * given by hand (or from nothing), with the reviews made since then, and none from before it was last sent back
 * to New. Null when there is nothing to replay and the row stays as it is: no reviews since (a box changed by
 * hand is the latest event), or fewer logged reviews than the kanji has had (an old backup without its history).
 */
function replayWriting(
  row: ProgressRow & { kanji_id: number },
  resetAt: string,
  logged: readonly WritingLogRow[],
  scheduling: SchedulerOptions,
): { next: ScheduledWriting; lastReviewedAt: string } | null {
  const manual = manualMemoryOf(row.manual_memory);
  const start = manual && manual.lastReview >= resetAt ? manual : null;
  const after = start?.lastReview ?? resetAt;
  const reviews = logged.filter((r) => r.reviewed_at > after);
  const last = reviews[reviews.length - 1];
  if (!last) return null;
  // A box changed by hand after the last review, from before manual_memory was kept: it stays.
  if (!row.manual_memory && row.updated_at > last.reviewed_at && row.stability !== null) return null;
  // Not after a Back to New: the row's count may still hold reviews from before it (the other device reviewed the kanji
  // before it heard), and every review since is in the log.
  if (!(resetAt && !start) && (start?.reps ?? 0) + reviews.length < (row.reps ?? 0)) return null;
  const options = { ...scheduling, seed: writingSeed(row.kanji_id) };
  let next: ScheduledWriting | null = null;
  for (const review of reviews) {
    next = scheduleWriting(next?.memory ?? start, review.grade > 0, writingLoggedHard(review.grade, review.hint_used > 0), new Date(review.reviewed_at), options);
  }
  return next && { next, lastReviewedAt: last.reviewed_at };
}

/** `writing_progress` rows with the moment each kanji was last sent back to New ('' if never; `writingResetAtSql`). */
type ProgressWithReset = ProgressRow & { kanji_id: number; reset_at: string };
const PROGRESS_WITH_RESET = `SELECT *, ${writingResetAtSql('kanji_id')} AS reset_at FROM writing_progress`;

/**
 * After a sync (services/sync.ts): each kanji's memory from the merged review log, both devices' reviews
 * together, replayed from the memory last given by hand (`replayWriting`), so the latest event wins.
 */
export async function replayWritingAfterSync(): Promise<number> {
  const scheduling = await writingScheduling();
  return runInTransactionAsync(getDatabase(), (txn) => replayWritingRows(txn, scheduling, 'all'));
}

/**
 * `replayWritingAfterSync` inside a transaction the caller runs, for `scope`'s kanji only (by id): a sync that stores
 * only what changed (services/db/syncDiff.ts) replays the kanji whose row, logged reviews or Back to New it changed.
 * Reads the settings as the transaction has them.
 */
export async function replayWritingIn(txn: Txn, scope: 'all' | ReadonlySet<number>): Promise<number> {
  if (scope !== 'all' && scope.size === 0) return 0;
  return replayWritingRows(txn, await writingScheduling(), scope);
}

async function replayWritingRows(txn: Txn, scheduling: SchedulerOptions, scope: 'all' | ReadonlySet<number>): Promise<number> {
  const rows =
    scope === 'all'
      ? await txn.getAllAsync<ProgressWithReset>(PROGRESS_WITH_RESET)
      : await txn.getAllAsync<ProgressWithReset>(
          `${PROGRESS_WITH_RESET} WHERE kanji_id IN (SELECT value FROM json_each(?))`,
          JSON.stringify([...scope]),
        );
  if (scope !== 'all' && rows.length === 0) return 0;
  const logged =
    scope === 'all'
      ? await loggedWritingReviews(txn, rows.length < BULK_LOG_FROM ? rows.map((r) => r.kanji_id) : undefined)
      : await loggedWritingReviewsOf(txn, rows.map((r) => r.kanji_id));
  const saves: [number, ScheduledWriting, string][] = [];
  for (const row of rows) {
    const result = replayWriting(row, row.reset_at, logged.get(row.kanji_id) ?? [], scheduling);
    if (!result) continue;
    const { next, lastReviewedAt } = result;
    saves.push([row.kanji_id, { ...next, box: boxForStability(next.memory.stability) }, lastReviewedAt]);
  }
  await saveProgressInBulk(txn, saves);
  return saves.length;
}

/**
 * Gives kanji their FSRS memory by replaying their logged writing reviews (practice included). Without
 * `recompute`: only kanji that have none (from before FSRS, or restored from an older backup); changes
 * made after the last review (a manual box, a drill miss) win: a lower box than the replay is kept, and so
 * is an earlier due date, and a kanji with no logged review gets a memory typical of its box. With
 * `recompute` (after loading optimized parameters): every kanji with reviews, replayed as after a sync
 * (`replayWriting`), keeping its due date. Run after opening the database and after a restore; does nothing
 * once every kanji has a memory.
 */
export async function rebuildWritingMemory({ recompute = false }: { recompute?: boolean } = {}): Promise<number> {
  const db = getDatabase();
  const rows = await db.getAllAsync<ProgressWithReset>(
    `${PROGRESS_WITH_RESET} ${recompute ? '' : 'WHERE stability IS NULL'}`,
  );
  if (rows.length === 0) return 0;
  const scheduling = await writingScheduling();
  await runInTransactionAsync(db, (txn) => rebuildWritingRows(txn, rows, scheduling, recompute));
  return rows.length;
}

/** `rebuildWritingMemory()` (the kanji without a memory) inside a transaction the caller runs (a sync's). */
export async function rebuildWritingMemoryIn(txn: Txn): Promise<number> {
  const rows = await txn.getAllAsync<ProgressWithReset>(`${PROGRESS_WITH_RESET} WHERE stability IS NULL`);
  if (rows.length === 0) return 0;
  await rebuildWritingRows(txn, rows, await writingScheduling(), false);
  return rows.length;
}

async function rebuildWritingRows(
  txn: Txn,
  rows: readonly ProgressWithReset[],
  scheduling: SchedulerOptions,
  recompute: boolean,
): Promise<void> {
  const logged = await loggedWritingReviews(txn, rows.length < BULK_LOG_FROM ? rows.map((r) => r.kanji_id) : undefined);
  const saves: [number, ScheduledWriting, string][] = [];
  for (const row of rows) {
    if (!isLeitnerBox(row.box)) continue;
    if (recompute) {
      const result = replayWriting(row, row.reset_at, logged.get(row.kanji_id) ?? [], scheduling);
      if (!result) continue;
      saves.push([row.kanji_id, { ...result.next, dueDate: row.due_date ?? result.next.dueDate }, row.updated_at]);
      continue;
    }
    const options = { ...scheduling, seed: writingSeed(row.kanji_id) };
    // As `replayWriting` reads the log: from the memory last given by hand, with no review from before it nor from
    // before the kanji was last sent back to New.
    const manual = manualMemoryOf(row.manual_memory);
    const start = manual && manual.lastReview >= row.reset_at ? manual : null;
    const after = start?.lastReview ?? row.reset_at;
    let next: ScheduledWriting | null = null;
    for (const review of logged.get(row.kanji_id) ?? []) {
      if (review.reviewed_at <= after) continue;
      const at = new Date(review.reviewed_at);
      next = scheduleWriting(next?.memory ?? start, review.grade > 0, writingLoggedHard(review.grade, review.hint_used > 0), at, options);
    }
    if (!next || next.box > row.box) {
      next = memoryForBox(row.box, new Date(row.updated_at), next?.memory ?? start, options);
    }
    const oldDue = leitnerDueDate(row.box, row.updated_at);
    const dueDate = next.dueDate < oldDue ? next.dueDate : oldDue;
    saves.push([row.kanji_id, { ...next, box: boxForStability(next.memory.stability), dueDate }, row.updated_at]);
  }
  await saveProgressInBulk(txn, saves);
  // A kept due date or a box's typical memory is not what the log replays to: the next sync replays every kanji.
  if (saves.length > 0) await markMemoriesToReplay(txn);
}
