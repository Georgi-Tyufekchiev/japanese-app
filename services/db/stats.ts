import { summarizeCalibration, type Calibration, type CalibrationPoint } from '@/services/srs/calibration';
import { addLocalDays, localDateString } from '@/services/srs/dates';
import { ratingFromQuality, retrievability, scheduleReview, type CardMemory } from '@/services/srs/fsrs';
import { scheduleWriting } from '@/services/srs/writingSchedule';
import type { ForecastDay } from '@/types/review';

import { getDatabase } from './connection';
import { flashcardScheduling, flashcardSeed } from './flashcards';
import type { RetentionKind } from './fsrsParameters';
import { writingResetAtSql } from './tombstones';
import { manualMemoryOf, writingScheduling } from './writing';

/**
 * Statistics that help decide how to study, all derived from the review log and the cards (nothing stored, so no
 * migration, backup or sync change). Shared with Onigi Reader's Stats.
 */

interface LoggedReview {
  grade: number;
  hint_used: number;
  practice: number;
  reviewed_at: string;
}

const localDay = (iso: string) => localDateString(new Date(iso));

/**
 * How well the schedule predicts, over the last `days` days: each counted review's predicted chance of recall
 * (FSRS's retrievability from the item's replayed memory, with the parameters in use now) against whether it was
 * remembered. Counts exactly the reviews `getMeasuredRetention` counts (graded, on a later day than the item's
 * previous review), but replays from each item's first review, as the schedule itself does.
 */
export async function getCalibration(kind: RetentionKind, days = 90, now: Date = new Date()): Promise<Calibration> {
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  const points = kind === 'writing' ? await writingPoints(since) : await cardPoints(kind, since);
  return summarizeCalibration(points);
}

async function cardPoints(kind: Exclude<RetentionKind, 'writing'>, since: string): Promise<CalibrationPoint[]> {
  const stored = kind === 'kanji' ? 'kanji' : kind === 'word' ? 'word' : 'wordprod';
  const mode = kind === 'production' ? 'produce' : 'flashcard';
  const column = kind === 'kanji' ? 'kanji_id' : 'word_id';
  // A word card only replays its own reviews, those since the card was made (as rebuildFlashcardMemory does).
  const rows = await getDatabase().getAllAsync<LoggedReview & { ref: number }>(
    `SELECT r.${column} AS ref, r.grade, r.hint_used, r.practice, r.reviewed_at
       FROM review_log r
       LEFT JOIN srs_cards c ON c.kind = '${stored}' AND c.ref_id = r.${column}
      WHERE r.mode = '${mode}' AND r.${column} IS NOT NULL
        AND (c.created_at IS NULL OR '${stored}' = 'kanji' OR r.reviewed_at >= c.created_at)
      ORDER BY r.${column}, r.reviewed_at, r.id`,
  );
  const options = await flashcardScheduling(stored);
  const points: CalibrationPoint[] = [];
  let item = -1;
  let memory: CardMemory | null = null;
  let previousDay = '';
  for (const row of rows) {
    if (row.ref !== item) {
      item = row.ref;
      memory = null;
      previousDay = '';
    }
    const at = new Date(row.reviewed_at);
    const day = localDay(row.reviewed_at);
    if (memory && previousDay < day && row.practice === 0 && row.reviewed_at >= since) {
      points.push({ predicted: retrievability(memory, at, options), remembered: row.grade >= 3 });
    }
    memory = scheduleReview(memory, ratingFromQuality(row.grade), at, { ...options, seed: flashcardSeed(stored, row.ref) }).memory;
    previousDay = day;
  }
  return points;
}

async function writingPoints(since: string): Promise<CalibrationPoint[]> {
  const db = getDatabase();
  // Each kanji's replay starts from the memory last given by hand, and after the last Back to New (replayWriting).
  const [rows, starts] = await Promise.all([
    db.getAllAsync<LoggedReview & { kanji_id: number; reset_at: string }>(
      `SELECT r.kanji_id, r.grade, r.hint_used, r.practice, r.reviewed_at,
              ${writingResetAtSql('r.kanji_id')} AS reset_at
         FROM review_log r WHERE r.mode = 'writing' AND r.kanji_id IS NOT NULL
        ORDER BY r.kanji_id, r.reviewed_at, r.id`,
    ),
    db.getAllAsync<{ kanji_id: number; manual_memory: string | null }>(
      'SELECT kanji_id, manual_memory FROM writing_progress WHERE manual_memory IS NOT NULL',
    ),
  ]);
  const manual = new Map(starts.map((s) => [s.kanji_id, manualMemoryOf(s.manual_memory)]));
  const options = await writingScheduling();
  const points: CalibrationPoint[] = [];
  let item = -1;
  let memory: CardMemory | null = null;
  let previousDay = '';
  let from = '';
  for (const row of rows) {
    if (row.kanji_id !== item) {
      item = row.kanji_id;
      const hand = manual.get(item) ?? null;
      const start = hand && hand.lastReview >= row.reset_at ? hand : null;
      memory = start;
      from = start?.lastReview ?? row.reset_at;
      previousDay = start ? localDay(start.lastReview) : '';
    }
    if (row.reviewed_at <= from) continue;
    const at = new Date(row.reviewed_at);
    const day = localDay(row.reviewed_at);
    if (memory && previousDay < day && row.practice === 0 && row.reviewed_at >= since) {
      points.push({ predicted: retrievability(memory, at, options), remembered: row.grade > 0 });
    }
    memory = scheduleWriting(memory, row.grade > 0, row.hint_used > 0, at, { ...options, seed: `writing:${item}` }).memory;
    previousDay = day;
  }
  return points;
}

/** The longest a review can take and still count as one (a card left open for ten minutes isn't a review). */
export const REVIEW_TIME_CAP_MS = 120_000;
/** The shortest: a mis-tap is not a review of memory. */
export const REVIEW_TIME_FLOOR_MS = 500;
/** A median is shown once this many reviews recorded a time. */
export const REVIEW_TIME_MIN = 20;

export interface ReviewTime {
  /** Reviews that recorded how long they took, within the cap. */
  counted: number;
  /** Median seconds a review takes; null with fewer than `REVIEW_TIME_MIN`. */
  medianSeconds: number | null;
  /** Minutes spent on reviews of this kind (graded and practice) per local day, the last `days` days, oldest first. */
  minutesPerDay: { date: string; minutes: number }[];
}

/**
 * How long reviews of `kind` take, from the durations reviews record (`duration_ms`). Reviews made before a device
 * recorded it have none and are left out, so the number says nothing about them.
 */
export async function getReviewTime(kind: RetentionKind, days = 14, now: Date = new Date()): Promise<ReviewTime> {
  const filter =
    kind === 'writing'
      ? "mode = 'writing'"
      : kind === 'kanji'
        ? "mode = 'flashcard' AND kanji_id IS NOT NULL"
        : kind === 'word'
          ? "mode = 'flashcard' AND word_id IS NOT NULL"
          : "mode = 'produce'";
  const since = new Date(now.getTime() - 90 * 86_400_000).toISOString();
  const rows = await getDatabase().getAllAsync<{ duration_ms: number; reviewed_at: string }>(
    `SELECT duration_ms, reviewed_at FROM review_log
      WHERE ${filter} AND duration_ms >= ? AND duration_ms <= ? AND reviewed_at >= ? ORDER BY reviewed_at`,
    REVIEW_TIME_FLOOR_MS,
    REVIEW_TIME_CAP_MS,
    since,
  );
  const sorted = rows.map((r) => r.duration_ms).sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length === 0 ? null : sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  const perDay = new Map<string, number>();
  for (const row of rows) {
    const day = localDay(row.reviewed_at);
    perDay.set(day, (perDay.get(day) ?? 0) + row.duration_ms);
  }
  const dates = Array.from({ length: days }, (_, i) => addLocalDays(now, i - days + 1));
  return {
    counted: sorted.length,
    medianSeconds: sorted.length >= REVIEW_TIME_MIN && median !== null ? median / 1000 : null,
    minutesPerDay: dates.map((date) => ({ date, minutes: (perDay.get(date) ?? 0) / 60_000 })),
  };
}

async function dueByDay(table: 'writing_progress' | 'srs_cards', extra: string, days: number, now: Date): Promise<ForecastDay[]> {
  const dates = Array.from({ length: days }, (_, i) => addLocalDays(now, i + 1));
  const rows = await getDatabase().getAllAsync<{ due_date: string; count: number }>(
    `SELECT due_date, COUNT(*) AS count FROM ${table}
      WHERE ${extra} due_date >= ? AND due_date <= ? GROUP BY due_date`,
    dates[0],
    dates[dates.length - 1],
  );
  return dates.map((date) => ({ date, count: rows.find((r) => r.due_date === date)?.count ?? 0 }));
}

/**
 * Kanji due for a writing review on each of the next `days` days (tomorrow onwards). Only what is already scheduled:
 * it leaves out items that come due again after a review, and new ones.
 */
export const getWritingForecast = (days = 30, now: Date = new Date()): Promise<ForecastDay[]> =>
  dueByDay('writing_progress', '', days, now);

/** Flashcards already scheduled for each of the next `days` days (English -> Japanese cards left out, as in the due count). */
export const getCardForecast = (days = 30, now: Date = new Date()): Promise<ForecastDay[]> =>
  dueByDay('srs_cards', "kind != 'wordprod' AND", days, now);
