import { inLocalDay, localDateString } from '@/services/srs/dates';
import type { KanjiSummary, KanjiSummaryRow } from '@/types/kanji';
import { encodeWritingSource, type WritingSource } from '@/types/review';
import { computeStreak, dayIndex, estimateMinutes, type Streak } from '@/utils/today';

import { getDatabase } from './connection';
import { flashcardDay, getFlashcardQueue, getFlashcardSettings } from './flashcards';
import { getFsrsParameters } from './fsrsParameters';
import { PROGRESS_JOIN, SUMMARY_COLUMNS, toKanjiSummary } from './queries';
import { getWritingQueue, getWritingSettings } from './writing';

export interface TodayPlan {
  /** Route param for the writing session (the Review tab's chosen source). */
  writingSource: string;
  writing: { due: number; fresh: number };
  flashcards: { due: number; fresh: number };
  /** My words: the learner's own flashcard deck (reviewed from the Review tab). */
  myWords: { due: number; fresh: number };
  /** Reviews already done today. */
  done: { writing: number; flashcards: number };
  /** Due reviews past the daily limits (Review settings): they wait for the next day. */
  waiting: number;
  minutes: number;
  streak: Streak;
}

/** Every local day with a review, newest first (the one scan of review_log's days: streak and journey both come from it). */
export async function getStudyDays(): Promise<string[]> {
  const rows = await getDatabase().getAllAsync<{ day: string }>(
    `SELECT DISTINCT date(reviewed_at, 'localtime') AS day FROM review_log ORDER BY day DESC`,
  );
  return rows.map((r) => r.day);
}

/**
 * The plan and the study days it was built from, so the journey (services/db/journey.ts) takes its numbers from the
 * same scan instead of reading review_log's days again (docs/db-performance.md D2). Each setting, due list and count
 * is read once and passed down.
 */
export async function getTodayPlanWithStudyDays(now: Date = new Date()): Promise<{ plan: TodayPlan; studyDays: string[] }> {
  const db = getDatabase();
  const today = localDateString(now);
  const [writingSettings, cardSettings, fsrs, doneRows, studyDays] = await Promise.all([
    getWritingSettings(),
    getFlashcardSettings(),
    getFsrsParameters(),
    db.getAllAsync<{ mode: 'writing' | 'flashcard' | 'produce'; count: number }>(
      // Today's set: practice rounds count for the streak but not as reviews done.
      `SELECT mode, COUNT(*) AS count FROM review_log
        WHERE ${inLocalDay('reviewed_at', today)} AND practice = 0 GROUP BY mode`,
    ),
    getStudyDays(),
  ]);
  const day = flashcardDay(cardSettings, now, fsrs.flashcards?.parameters ?? null);
  const [writing, cards, mine] = await Promise.all([
    getWritingQueue(writingSettings.source, writingSettings.dailyNewLimit, now.toISOString(), {
      settings: writingSettings,
      parameters: fsrs.writing?.parameters ?? null,
    }),
    getFlashcardQueue(cardSettings, now, 'main', day),
    getFlashcardQueue(cardSettings, now, 'mine', day),
  ]);
  const count = (mode: 'writing' | 'flashcard' | 'produce') => doneRows.find((r) => r.mode === mode)?.count ?? 0;
  const writingLeft = writing.due.length + writing.fresh.length;
  const cardsLeft = cards.due.length + cards.fresh.length + mine.due.length + mine.fresh.length;
  const plan: TodayPlan = {
    writingSource: encodeWritingSource(writingSettings.source),
    writing: { due: writing.due.length, fresh: writing.fresh.length },
    flashcards: { due: cards.due.length, fresh: cards.fresh.length },
    myWords: { due: mine.due.length, fresh: mine.fresh.length },
    done: { writing: count('writing'), flashcards: count('flashcard') + count('produce') },
    waiting: writing.waiting + cards.waiting + mine.waiting,
    minutes: estimateMinutes(writingLeft, cardsLeft),
    streak: computeStreak(studyDays, today),
  };
  return { plan, studyDays };
}

/** Everything the Today tab's plan shows: what is left, what is done, and the streak. */
export async function getTodayPlan(now: Date = new Date()): Promise<TodayPlan> {
  return (await getTodayPlanWithStudyDays(now)).plan;
}

/**
 * The kanji of the day: the same all day, chosen from the chosen source's kanji not yet mastered (its own
 * setting on the Today tab, separate from the writing review's), falling back to all kanji. Computed from the date alone, so the widgets'
 * snapshot (services/widget.ts) can work out the next days ahead.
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
