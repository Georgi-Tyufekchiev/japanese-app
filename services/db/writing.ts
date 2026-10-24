import { LEITNER_DUE_DATE_SQL, nextLeitnerBox } from '@/services/srs/leitner';
import { localDateString } from '@/services/srs/dates';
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
import { boolSetting, intSetting, readSettingObject, writeSettingObject } from './settings';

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
      WHERE ${where.sql} AND ${LEITNER_DUE_DATE_SQL} <= date(?, 'localtime')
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
        AND (${isList ? 'wp.kanji_id IS NULL OR ' : ''}${LEITNER_DUE_DATE_SQL} > date(?, 'localtime'))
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
  return runInTransactionAsync(getDatabase(), async (txn) => {
    const row = await txn.getFirstAsync<{ box: number }>('SELECT box FROM writing_progress WHERE kanji_id = ?', kanjiId);
    const from: LeitnerStatus = row && isLeitnerBox(row.box) ? row.box : null;
    if (from === null) {
      await txn.runAsync('INSERT INTO writing_progress (kanji_id, box, updated_at) VALUES (?, 1, ?)', kanjiId, now);
      return { from, to: 1 };
    }
    if (passed) return { from, to: from };
    await txn.runAsync('UPDATE writing_progress SET box = 1, updated_at = ? WHERE kanji_id = ?', now, kanjiId);
    const today = localDateString(new Date(now));
    await txn.runAsync(
      "UPDATE srs_cards SET due_date = ? WHERE kind = 'kanji' AND ref_id = ? AND due_date > ?",
      today,
      kanjiId,
      today,
    );
    return { from, to: 1 };
  });
}

/** Number of practised kanji due today, across everything. */
export async function getWritingDueCount(now: string = new Date().toISOString()): Promise<number> {
  const row = await getDatabase().getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count
       FROM writing_progress wp
       JOIN kanji k ON k.id = wp.kanji_id
      WHERE ${LEITNER_DUE_DATE_SQL} <= date(?, 'localtime')`,
    now,
  );
  return row?.count ?? 0;
}

// ---------------------------------------------------------------------------
// Grading
// ---------------------------------------------------------------------------

/**
 * Records a self-graded writing review: moves the kanji to its next Leitner box (restarting its
 * interval) and appends to review_log. A failure also makes the kanji's flashcard due today.
 */
export async function recordWritingReview(
  kanjiId: number,
  passed: boolean,
  options: { durationMs?: number | null; hintUsed?: boolean; now?: string } = {},
): Promise<WritingReviewResult> {
  const now = options.now ?? new Date().toISOString();
  let result: WritingReviewResult | null = null;
  await runInTransactionAsync(getDatabase(), async (txn) => {
    const exists = await txn.getFirstAsync<{ id: number }>('SELECT id FROM kanji WHERE id = ?', kanjiId);
    if (!exists) throw new Error(`No kanji with id ${kanjiId}`);
    const row = await txn.getFirstAsync<{ box: number }>('SELECT box FROM writing_progress WHERE kanji_id = ?', kanjiId);
    const from: LeitnerStatus = row && isLeitnerBox(row.box) ? row.box : null;
    const to = nextLeitnerBox(from, passed);
    await txn.runAsync(
      `INSERT INTO writing_progress (kanji_id, box, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (kanji_id) DO UPDATE SET box = excluded.box, updated_at = excluded.updated_at`,
      kanjiId,
      to,
      now,
    );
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
    result = { from, to };
  });
  if (!result) throw new Error('Review was not recorded.');
  return result;
}
