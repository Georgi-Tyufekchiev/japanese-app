import { LEITNER_DUE_DATE_SQL, nextLeitnerBox } from '@/services/srs/leitner';
import { localDateString } from '@/services/srs/sm2';
import { isLeitnerBox, type KanjiSummaryRow, type LeitnerStatus } from '@/types/kanji';
import {
  DAILY_NEW_LIMIT_MAX,
  DEFAULT_WRITING_SETTINGS,
  isWritingSource,
  type WritingQueue,
  type WritingReviewResult,
  type WritingSettings,
  type WritingSource,
} from '@/types/review';

import { getDatabase } from './database';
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

  const freshRows =
    allowance === 0
      ? []
      : source.kind === 'list'
        ? await db.getAllAsync<KanjiSummaryRow>(
            `SELECT ${SUMMARY_COLUMNS}
               FROM kanji_list_items i
               JOIN kanji k ON k.id = i.kanji_id
               ${PROGRESS_JOIN}
              WHERE i.list_id = ? AND wp.kanji_id IS NULL
              ORDER BY i.added_at, i.rowid
              LIMIT ?`,
            source.listId,
            allowance,
          )
        : await db.getAllAsync<KanjiSummaryRow>(
            `SELECT ${SUMMARY_COLUMNS}
               FROM kanji k
               ${PROGRESS_JOIN}
              WHERE ${where.sql} AND wp.kanji_id IS NULL
              ORDER BY ${BROWSE_ORDER}
              LIMIT ?`,
            ...where.params,
            allowance,
          );

  return { due: dueRows.map(toKanjiSummary), fresh: freshRows.map(toKanjiSummary), newToday };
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
  await getDatabase().withExclusiveTransactionAsync(async (txn) => {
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
