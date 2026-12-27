import { inLocalDay, localDateString } from '@/services/srs/dates';
import { literalFromKanjiId } from '@/types/kanji';
import { PRACTICE_LOG_FORMATS, type PracticeLogEntry, type PracticeLogFormat, type PracticeLogKind } from '@/types/practice';
import { canonicalPatternId } from '@/utils/grammarPatterns';
import type { PracticeCount } from '@/utils/statsPage';

import { getDatabase } from './connection';
import { runInTransactionAsync } from './transaction';
import type { Database } from './dbTypes';

/**
 * Practice's answers in the formats with no card (docs/practice.md 5): Readings, Listening, Fill the gap and Compounds.
 * A row counts its local day as a study day (streak, Tama's journey) and brings a missed word back first. It never moves
 * FSRS, a box or Tricky kanji: those read review_log only, and a Compounds miss sets its kanji to Starting itself
 * (`setLeitnerStatus`). Rows are only ever added; a restore replaces them all.
 *
 * The lesson grammar drill (docs/grammar-drill.md) keeps its answers here too, as format `'grammar'` rows naming a
 * pattern (`pattern_id`) instead of a word or kanji: they count for the streak, the journey and Today in the same way,
 * and have their own misses (`getGrammarMisses`), never Practice's.
 *
 * Words answered in Reels and the gap game are `'song'` rows (`recordSongAnswer`): the day counts, and Stats shows the share right.
 */

/** How far back a miss still comes first (`getPracticeMisses`). */
export const PRACTICE_MISS_DAYS = 30;

export interface PracticeAnswer {
  /** A Practice format, `'grammar'` (the lesson grammar drill, which needs `patternId`) or `'song'`. */
  format: PracticeLogKind;
  /** The word asked (null for grammar). */
  wordId: number | null;
  /** Fill the gap: the hidden kanji; Compounds: the kanji written (one row per kanji). */
  kanjiId?: number | null;
  /** Grammar only: the pattern drilled (`utils/grammarPatterns.ts` id). */
  patternId?: string | null;
  correct: boolean;
}

/** Keeps one answer, as it is given. */
export async function recordPracticeAnswer(answer: PracticeAnswer, now: Date = new Date(), txn?: Database): Promise<void> {
  const kanjiId = answer.kanjiId ?? null;
  const patternId = answer.patternId ?? null;
  if ((answer.format === 'grammar') !== (patternId !== null)) throw new Error('A grammar answer, and only one, names a pattern.');
  if (answer.wordId === null && kanjiId === null && patternId === null) throw new Error('A practice answer needs a word or a kanji.');
  const write = (db: Database) => db.runAsync(
    'INSERT INTO practice_log (format, word_id, kanji_id, pattern_id, correct, answered_at) VALUES (?, ?, ?, ?, ?, ?)',
    answer.format,
    answer.wordId,
    kanjiId,
    patternId,
    answer.correct ? 1 : 0,
    now.toISOString(),
  );
  if (txn) await write(txn);
  else await runInTransactionAsync(getDatabase(), write);
}

/** A word answered in Reels or the gap game. A failure to keep it never stops the song. */
export async function recordSongAnswer(wordId: number, correct: boolean, now: Date = new Date()): Promise<void> {
  try {
    await recordPracticeAnswer({ format: 'song', wordId, correct }, now);
  } catch (e) {
    console.warn('A song answer was not kept', e);
  }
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
        WHERE format NOT IN ('grammar', 'song') AND word_id IS NOT NULL AND answered_at >= ?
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

/**
 * The grammar patterns whose latest grammar answer (within `days`) was a miss, newest miss first; a right answer later
 * drops it, as in `getPracticeMisses`. The grammar drill blanks these first (docs/grammar-drill.md).
 */
export async function getGrammarMisses(now: Date = new Date(), days = PRACTICE_MISS_DAYS): Promise<string[]> {
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  const rows = await getDatabase().getAllAsync<{ pattern_id: string; correct: number }>(
    `WITH latest AS (
       SELECT pattern_id, correct, answered_at, id,
              ROW_NUMBER() OVER (PARTITION BY pattern_id ORDER BY answered_at DESC, id DESC) AS rn
         FROM practice_log
        WHERE format = 'grammar' AND answered_at BETWEEN ? AND ?
     )
     SELECT pattern_id, correct FROM latest WHERE rn = 1 ORDER BY answered_at DESC, id DESC`,
    since, now.toISOString(),
  );
  // A correct answer under a renamed pattern must also clear the old name's miss.
  const seen = new Set<string>();
  const misses: string[] = [];
  for (const row of rows) {
    const id = canonicalPatternId(row.pattern_id);
    if (seen.has(id)) continue;
    seen.add(id);
    if (!row.correct) misses.push(id);
  }
  return misses;
}

/**
 * Each drilled pattern's latest grammar answer (ISO 8601 UTC), right or wrong, for the drill's "practised longest ago";
 * a pattern never drilled is absent.
 */
export async function getGrammarLastPractised(): Promise<Map<string, string>> {
  const rows = await getDatabase().getAllAsync<{ pattern_id: string; at: string }>(
    `SELECT pattern_id, MAX(answered_at) AS at FROM practice_log WHERE format = 'grammar' GROUP BY pattern_id`,
  );
  const last = new Map<string, string>();
  for (const { pattern_id, at } of rows) {
    const id = canonicalPatternId(pattern_id);
    if (at > (last.get(id) ?? '')) last.set(id, at);
  }
  return last;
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

/** The answers since `days` ago, counted by kind of question and, for grammar, by pattern (Stats, "In practice"). */
export async function getPracticeCounts(days: number, now: Date = new Date()): Promise<PracticeCount[]> {
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  return getDatabase().getAllAsync<PracticeCount>(
    `SELECT format, pattern_id AS patternId, COUNT(*) AS total, SUM(correct) AS right
       FROM practice_log WHERE answered_at >= ? GROUP BY format, pattern_id`,
    since,
  );
}

/** A practice_log row as backups carry it (kanji by literal). */
export interface PracticeLogRow {
  format: PracticeLogKind;
  word_id: number | null;
  kanji_id: number | null;
  pattern_id: string | null;
  correct: number;
  answered_at: string;
}

/** `patternId` only on grammar rows, so older rows keep their shape (and their sync keys). */
export const toPracticeLogEntry = (r: PracticeLogRow): PracticeLogEntry => ({
  format: r.format,
  literal: r.kanji_id === null ? null : literalFromKanjiId(r.kanji_id),
  wordId: r.word_id,
  ...(r.pattern_id === null ? {} : { patternId: r.pattern_id }),
  correct: r.correct === 1,
  answeredAt: r.answered_at,
});

/** The order backups carry the answers in: oldest first. */
export const PRACTICE_LOG_ORDER = 'ORDER BY answered_at, id';

/** Every answer, oldest first, as backups carry them (kanji by literal). */
export async function getPracticeLog(): Promise<PracticeLogEntry[]> {
  const rows = await getDatabase().getAllAsync<PracticeLogRow>(
    `SELECT format, word_id, kanji_id, pattern_id, correct, answered_at FROM practice_log ${PRACTICE_LOG_ORDER}`,
  );
  return rows.map(toPracticeLogEntry);
}
