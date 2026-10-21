import { localDateString } from '@/services/srs/sm2';
import type { KanjiSummary, KanjiSummaryRow } from '@/types/kanji';
import { encodeWritingSource, type WritingSource } from '@/types/review';
import { computeStreak, dayIndex, estimateMinutes, type Streak } from '@/utils/today';

import { getDatabase } from './database';
import { getFlashcardQueue, getFlashcardSettings } from './flashcards';
import { PROGRESS_JOIN, SUMMARY_COLUMNS, toKanjiSummary } from './queries';
import { getWritingQueue, getWritingSettings } from './writing';

export interface TodayPlan {
  /** Route param for the writing session (the Review tab's chosen source). */
  writingSource: string;
  writing: { due: number; fresh: number };
  flashcards: { due: number; fresh: number };
  /** Reviews already done today. */
  done: { writing: number; flashcards: number };
  minutes: number;
  streak: Streak;
}

/** Everything the Dashboard's Today card shows: what is left, what is done, and the streak. */
export async function getTodayPlan(now: Date = new Date()): Promise<TodayPlan> {
  const db = getDatabase();
  const today = localDateString(now);
  const [writingSettings, cardSettings, doneRows, dateRows] = await Promise.all([
    getWritingSettings(),
    getFlashcardSettings(),
    db.getAllAsync<{ mode: 'writing' | 'flashcard'; count: number }>(
      `SELECT mode, COUNT(*) AS count FROM review_log
        WHERE date(reviewed_at, 'localtime') = ? GROUP BY mode`,
      today,
    ),
    db.getAllAsync<{ day: string }>(
      `SELECT DISTINCT date(reviewed_at, 'localtime') AS day FROM review_log ORDER BY day DESC LIMIT 1000`,
    ),
  ]);
  const [writing, cards] = await Promise.all([
    getWritingQueue(writingSettings.source, writingSettings.dailyNewLimit, now.toISOString()),
    getFlashcardQueue(cardSettings, now),
  ]);
  const count = (mode: 'writing' | 'flashcard') => doneRows.find((r) => r.mode === mode)?.count ?? 0;
  const writingLeft = writing.due.length + writing.fresh.length;
  const cardsLeft = cards.due.length + cards.fresh.length;
  return {
    writingSource: encodeWritingSource(writingSettings.source),
    writing: { due: writing.due.length, fresh: writing.fresh.length },
    flashcards: { due: cards.due.length, fresh: cards.fresh.length },
    done: { writing: count('writing'), flashcards: count('flashcard') },
    minutes: estimateMinutes(writingLeft, cardsLeft),
    streak: computeStreak(
      dateRows.map((r) => r.day),
      today,
    ),
  };
}

/** Reviews (writing and flashcards) per local date since `since` (YYYY-MM-DD), for the study calendar. */
export async function getStudyCounts(since: string): Promise<Record<string, number>> {
  const rows = await getDatabase().getAllAsync<{ day: string; count: number }>(
    `SELECT date(reviewed_at, 'localtime') AS day, COUNT(*) AS count
       FROM review_log
      WHERE date(reviewed_at, 'localtime') >= ?
      GROUP BY day`,
    since,
  );
  return Object.fromEntries(rows.map((row) => [row.day, row.count]));
}

/**
 * The kanji of the day: the same all day, chosen from the chosen source's kanji not yet mastered (its own
 * Dashboard setting, separate from the writing review's), falling back to all kanji. Computed from the date alone, so a future
 * home-screen widget can reproduce it.
 */
export async function getKanjiOfTheDay(source: WritingSource, now: Date = new Date()): Promise<KanjiSummary | null> {
  const db = getDatabase();
  const where =
    source.kind === 'jlpt'
      ? { sql: 'k.jlpt = ?', params: [source.level] }
      : source.kind === 'list'
        ? { sql: 'k.id IN (SELECT kanji_id FROM kanji_list_items WHERE list_id = ?)', params: [source.listId] }
        : { sql: 'k.jlpt IS NOT NULL', params: [] as number[] };
  let ids = await db.getAllAsync<{ id: number }>(
    `SELECT k.id FROM kanji k ${PROGRESS_JOIN}
      WHERE ${where.sql} AND (wp.box IS NULL OR wp.box < 5)
      ORDER BY k.id`,
    ...where.params,
  );
  if (ids.length === 0) ids = await db.getAllAsync<{ id: number }>('SELECT id FROM kanji ORDER BY id');
  if (ids.length === 0) return null;
  const id = ids[dayIndex(localDateString(now), ids.length)].id;
  const row = await db.getFirstAsync<KanjiSummaryRow>(
    `SELECT ${SUMMARY_COLUMNS} FROM kanji k ${PROGRESS_JOIN} WHERE k.id = ?`,
    id,
  );
  return row ? toKanjiSummary(row) : null;
}
