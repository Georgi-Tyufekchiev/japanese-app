import { inLocalDay, localDateString } from '@/services/srs/dates';
import type { KanjiSummary, KanjiSummaryRow } from '@/types/kanji';
import { encodeWritingSource, type WritingSource } from '@/types/review';
import { computeStreak, dailyRotation, estimateMinutes, type Streak } from '@/utils/today';

import { getDatabase } from './connection';
import { flashcardDay, getFlashcardQueue, getFlashcardSettings } from './flashcards';
import { getFsrsParameters } from './fsrsParameters';
import { practiceAnswersOnDaySql } from './practiceLog';
import { PROGRESS_JOIN, SUMMARY_COLUMNS, toKanjiSummary } from './queries';
import { getUsableWritingSource, getWritingQueue, getWritingSettings } from './writing';

export interface TodayPlan {
  /** Route param for the writing session (the Review tab's chosen source). */
  writingSource: string;
  writing: { due: number; fresh: number };
  flashcards: { due: number; fresh: number };
  /** My words: the learner's own flashcard deck (reviewed from the Review tab). */
  myWords: { due: number; fresh: number };
  /**
   * Reviews already done today, each kanji or card once. `practice`: today's practice answers, card practice (review_log `practice = 1`) and
   * Practice's other formats (practice_log); they count for the streak, not as the day's reviews.
   */
  done: { writing: number; flashcards: number; practice: number };
  /** Due reviews past the daily limits or a writing pile (Review settings): they wait for another day. */
  waiting: number;
  minutes: number;
  streak: Streak;
}

/**
 * Every study day, newest first: a local day with a review or a practice answer (docs/practice.md 5). The one scan of
 * the days: the streak and Tama's journey both come from it.
 */
export async function getStudyDays(): Promise<string[]> {
  const rows = await getDatabase().getAllAsync<{ day: string }>(
    `SELECT day FROM (
       SELECT date(reviewed_at, 'localtime') AS day FROM review_log
       UNION SELECT date(answered_at, 'localtime') FROM practice_log
     ) ORDER BY day DESC`,
  );
  return rows.map((r) => r.day);
}

/**
 * Reviews and practice answers per local day since `from`: the same two tables and the same local-day rule as
 * `getStudyDays` (so a day is in the map exactly when it is a study day), for the PC's calendar and Stats.
 */
export async function getStudyDayCounts(from: Date): Promise<Map<string, number>> {
  const since = from.toISOString();
  const rows = await getDatabase().getAllAsync<{ day: string; n: number }>(
    `SELECT day, SUM(n) AS n FROM (
       SELECT date(reviewed_at, 'localtime') AS day, COUNT(*) AS n FROM review_log WHERE reviewed_at >= ? GROUP BY day
       UNION ALL SELECT date(answered_at, 'localtime') AS day, COUNT(*) AS n FROM practice_log WHERE answered_at >= ? GROUP BY day
     ) GROUP BY day`,
    [since, since],
  );
  return new Map(rows.map((r) => [r.day, r.n]));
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
    db.getAllAsync<{ mode: 'writing' | 'flashcard' | 'produce' | 'answer'; practice: number; count: number }>(
      // Today's set: practice rounds count for the streak but not as reviews done. Practice's other answers
      // (practice_log) in the same statement, as mode 'answer'. Cards and kanji are counted once each: Again repeats
      // are logged too (a word's two directions are two modes).
      `SELECT mode, practice, COUNT(DISTINCT COALESCE(kanji_id, -word_id)) AS count FROM review_log
        WHERE ${inLocalDay('reviewed_at', today)} GROUP BY mode, practice
       UNION ALL SELECT 'answer' AS mode, 1 AS practice, count FROM (${practiceAnswersOnDaySql(today)})`,
    ),
    getStudyDays(),
  ]);
  const day = flashcardDay(cardSettings, now, fsrs.flashcards?.parameters ?? null);
  // The Review tab's source as the session uses it (a list that is gone: all kanji); a statement only for a list.
  const writingSource = await getUsableWritingSource(writingSettings.source);
  const [writing, cards, mine] = await Promise.all([
    day.priorityListIds().then((priorityListIds) =>
      getWritingQueue(writingSource, writingSettings.dailyNewLimit, now.toISOString(), {
        settings: writingSettings,
        parameters: fsrs.writing?.parameters ?? null,
        priorityListIds,
      }),
    ),
    getFlashcardQueue(cardSettings, now, 'main', day),
    getFlashcardQueue(cardSettings, now, 'mine', day),
  ]);
  const count = (mode: 'writing' | 'flashcard' | 'produce') =>
    doneRows.find((r) => r.mode === mode && r.practice === 0)?.count ?? 0;
  const practised = doneRows.filter((r) => r.practice === 1).reduce((sum, r) => sum + r.count, 0);
  const writingLeft = writing.due.length + writing.fresh.length;
  const cardsLeft = cards.due.length + cards.fresh.length + mine.due.length + mine.fresh.length;
  const plan: TodayPlan = {
    writingSource: encodeWritingSource(writingSource),
    writing: { due: writing.due.length, fresh: writing.fresh.length },
    flashcards: { due: cards.due.length, fresh: cards.fresh.length },
    myWords: { due: mine.due.length, fresh: mine.fresh.length },
    done: { writing: count('writing'), flashcards: count('flashcard') + count('produce'), practice: practised },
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
 * setting on the Today tab, separate from the writing review's), falling back to all kanji. Computed from the date alone
 * (`dailyRotation`: a shuffled rotation, no kanji twice until the whole pool has had its turn), so the widgets' snapshot
 * (services/widget.ts) can work out the next days ahead. The pool is the kanji below box 5 in id order: when one reaches
 * Mastered or the source changes, the pool's size changes and the order is shuffled anew, which is accepted.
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
  const id = ids[dailyRotation(localDateString(now), ids.length)].id;
  const row = await db.getFirstAsync<KanjiSummaryRow>(
    `SELECT ${SUMMARY_COLUMNS} FROM kanji k ${PROGRESS_JOIN} WHERE k.id = ?`,
    id,
  );
  return row ? toKanjiSummary(row) : null;
}
