import { inLocalDay, localDateString } from '@/services/srs/dates';
import { literalFromKanjiId } from '@/types/kanji';
import { PRACTICE_LOG_FORMATS, type PracticeLogEntry, type PracticeLogFormat } from '@/types/practice';

import { getDatabase } from './connection';

/**
 * Practice's answers in the formats with no card (docs/practice.md 5): Readings, Listening, Fill the gap and Compounds.
 * A row counts its local day as a study day (streak, Tama's journey) and brings a missed word back first. It never moves
 * FSRS, a box or Tricky kanji: those read review_log only, and a Compounds miss sets its kanji to Starting itself
 * (`setLeitnerStatus`). Rows are only ever added; a restore replaces them all.
 */

/** How far back a miss still comes first (`getPracticeMisses`). */
export const PRACTICE_MISS_DAYS = 30;

export interface PracticeAnswer {
  format: PracticeLogFormat;
  /** The word asked. */
  wordId: number | null;
  /** Fill the gap: the hidden kanji; Compounds: the kanji written (one row per kanji). */
  kanjiId?: number | null;
  correct: boolean;
}

/** Keeps one answer, as it is given. */
export async function recordPracticeAnswer(answer: PracticeAnswer, now: Date = new Date()): Promise<void> {
  const kanjiId = answer.kanjiId ?? null;
  if (answer.wordId === null && kanjiId === null) throw new Error('A practice answer needs a word or a kanji.');
  await getDatabase().runAsync(
    'INSERT INTO practice_log (format, word_id, kanji_id, correct, answered_at) VALUES (?, ?, ?, ?, ?)',
    answer.format,
    answer.wordId,
    kanjiId,
    answer.correct ? 1 : 0,
    now.toISOString(),
  );
}

export type PracticeMisses = Record<PracticeLogFormat, number[]>;

/**
 * Per format, the words whose latest answer in that format (within `days`) was a miss, newest miss first; a right
 * answer later drops it. Compounds answer kanji by kanji, so there a word is missed while any of its kanji's latest
 * answers is a miss. Passed to the drills as `prefer`.
 */
export async function getPracticeMisses(now: Date = new Date(), days = PRACTICE_MISS_DAYS): Promise<PracticeMisses> {
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  const rows = await getDatabase().getAllAsync<{ format: PracticeLogFormat; word_id: number; at: string }>(
    `WITH latest AS (
       SELECT format, word_id, correct, answered_at,
              ROW_NUMBER() OVER (
                PARTITION BY format, word_id, CASE WHEN format = 'compounds' THEN kanji_id END
                ORDER BY answered_at DESC, id DESC
              ) AS rn
         FROM practice_log
        WHERE word_id IS NOT NULL AND answered_at >= ?
     )
     SELECT format, word_id, MAX(answered_at) AS at FROM latest
      WHERE rn = 1 AND correct = 0
      GROUP BY format, word_id
      ORDER BY at DESC, word_id`,
    since,
  );
  const misses = Object.fromEntries(PRACTICE_LOG_FORMATS.map((f) => [f, [] as number[]])) as PracticeMisses;
  for (const r of rows) misses[r.format].push(r.word_id);
  return misses;
}

/** The statement counting the practice answers of local day `today` (YYYY-MM-DD), for Today's own count (today.ts). */
export function practiceAnswersOnDaySql(today: string): string {
  return `SELECT COUNT(*) AS count FROM practice_log WHERE ${inLocalDay('answered_at', today)}`;
}

/** How many practice answers were given on `now`'s local day (this table only; card practice is in review_log). */
export async function getPracticeAnswersToday(now: Date = new Date()): Promise<number> {
  const row = await getDatabase().getFirstAsync<{ count: number }>(practiceAnswersOnDaySql(localDateString(now)));
  return row?.count ?? 0;
}

/** A practice_log row as backups carry it (kanji by literal). */
export interface PracticeLogRow {
  format: PracticeLogFormat;
  word_id: number | null;
  kanji_id: number | null;
  correct: number;
  answered_at: string;
}

export const toPracticeLogEntry = (r: PracticeLogRow): PracticeLogEntry => ({
  format: r.format,
  literal: r.kanji_id === null ? null : literalFromKanjiId(r.kanji_id),
  wordId: r.word_id,
  correct: r.correct === 1,
  answeredAt: r.answered_at,
});

/** The order backups carry the answers in: oldest first. */
export const PRACTICE_LOG_ORDER = 'ORDER BY answered_at, id';

/** Every answer, oldest first, as backups carry them (kanji by literal). */
export async function getPracticeLog(): Promise<PracticeLogEntry[]> {
  const rows = await getDatabase().getAllAsync<PracticeLogRow>(
    `SELECT format, word_id, kanji_id, correct, answered_at FROM practice_log ${PRACTICE_LOG_ORDER}`,
  );
  return rows.map(toPracticeLogEntry);
}
