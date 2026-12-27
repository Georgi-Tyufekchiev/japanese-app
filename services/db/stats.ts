import { summarizeCalibration, type Calibration } from '@/services/srs/calibration';
import {
  byMaturity,
  groupOutcomes,
  groupOutcomesBy,
  hintEffect,
  weakest,
  type OutcomeGroup,
  type ReviewOutcome,
} from '@/services/srs/outcomes';
import { addLocalDays, localDateString } from '@/services/srs/dates';
import { ratingFromQuality, retrievability, scheduleReview, type CardMemory } from '@/services/srs/fsrs';
import { scheduleWriting, WRITING_DUE_DATE_SQL, writingLoggedHard } from '@/services/srs/writingSchedule';
import type { ForecastDay } from '@/types/review';

import { getDatabase } from './connection';
import { flashcardScheduling, flashcardSeed, scheduledCardSql } from './flashcards';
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
  return summarizeCalibration(await getOutcomes(kind, since));
}

/**
 * The counted reviews of `kind` since `since` (an ISO time), each with the chance the schedule gave, how it went and
 * what the item's memory was like just before. Calibration, maturity and weak spots are all views of these.
 */
export async function getOutcomes(kind: RetentionKind, since: string): Promise<ReviewOutcome[]> {
  return kind === 'writing' ? writingOutcomes(since) : cardOutcomes(kind, since);
}

async function cardOutcomes(kind: Exclude<RetentionKind, 'writing'>, since: string): Promise<ReviewOutcome[]> {
  const stored = kind === 'kanji' ? 'kanji' : kind === 'word' ? 'word' : 'wordprod';
  const mode = kind === 'production' ? 'produce' : 'flashcard';
  const column = kind === 'kanji' ? 'kanji_id' : 'word_id';
  // A word card only replays its own reviews, those since the card was made (as rebuildFlashcardMemory does).
  const rows = await getDatabase().getAllAsync<LoggedReview & { ref: number; style: string | null }>(
    `SELECT r.${column} AS ref, r.grade, r.hint_used, r.practice, r.reviewed_at, r.style
       FROM review_log r
       LEFT JOIN srs_cards c ON c.kind = '${stored}' AND c.ref_id = r.${column}
      WHERE r.mode = '${mode}' AND r.${column} IS NOT NULL
        AND (c.created_at IS NULL OR '${stored}' = 'kanji' OR r.reviewed_at >= c.created_at)
      ORDER BY r.${column}, r.reviewed_at, r.id`,
  );
  const options = await flashcardScheduling(stored);
  const points: ReviewOutcome[] = [];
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
      points.push({ item, predicted: retrievability(memory, at, options), remembered: row.grade >= 3, stability: memory.stability, previousHint: false, style: row.style });
    }
    memory = scheduleReview(memory, ratingFromQuality(row.grade), at, { ...options, seed: flashcardSeed(stored, row.ref) }).memory;
    previousDay = day;
  }
  return points;
}

async function writingOutcomes(since: string): Promise<ReviewOutcome[]> {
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
  const points: ReviewOutcome[] = [];
  let item = -1;
  let memory: CardMemory | null = null;
  let previousDay = '';
  let previousHint = false;
  let from = '';
  for (const row of rows) {
    if (row.kanji_id !== item) {
      item = row.kanji_id;
      const hand = manual.get(item) ?? null;
      const start = hand && hand.lastReview >= row.reset_at ? hand : null;
      memory = start;
      from = start?.lastReview ?? row.reset_at;
      previousDay = start ? localDay(start.lastReview) : '';
      previousHint = false;
    }
    if (row.reviewed_at <= from) continue;
    const at = new Date(row.reviewed_at);
    const day = localDay(row.reviewed_at);
    if (memory && previousDay < day && row.practice === 0 && row.reviewed_at >= since) {
      points.push({ item, predicted: retrievability(memory, at, options), remembered: row.grade > 0, stability: memory.stability, previousHint, style: null });
    }
    memory = scheduleWriting(memory, row.grade > 0, writingLoggedHard(row.grade, row.hint_used > 0), at, { ...options, seed: `writing:${item}` }).memory;
    previousDay = day;
    previousHint = row.hint_used > 0;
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

/**
 * Flashcards already scheduled for each of the next `days` days (English -> Japanese cards left out, as in the due count;
 * word cards only of My words, `scheduledCardSql`).
 */
export const getCardForecast = (days = 30, now: Date = new Date()): Promise<ForecastDay[]> =>
  dueByDay('srs_cards', `kind != 'wordprod' AND ${scheduledCardSql('srs_cards')} AND`, days, now);

/** Kanji and flashcards overdue or due today: what is in none of the forecast's days (same cards as the forecasts). */
export async function countDueNow(now: Date = new Date()): Promise<number> {
  const today = localDateString(now);
  const row = await getDatabase().getFirstAsync<{ n: number }>(
    `SELECT (SELECT COUNT(*) FROM writing_progress wp WHERE ${WRITING_DUE_DATE_SQL} <= ?)
          + (SELECT COUNT(*) FROM srs_cards WHERE kind != 'wordprod' AND ${scheduledCardSql('srs_cards')} AND due_date <= ?) AS n`,
    today,
    today,
  );
  return row?.n ?? 0;
}

/** Where a kind of review goes well or badly: how it fares as memories age, after the outline, and by kind of item. */
export interface LearningProfile {
  counted: number;
  /** Share remembered over everything counted. */
  overall: number | null;
  maturity: OutcomeGroup[];
  /** Writing only (the outline is writing's hint). */
  hint: ReturnType<typeof hintEffect>;
  /** Groupings of the items (JLPT level, stroke count, part of speech) with the weakest ones named. */
  groups: { title: string; groups: OutcomeGroup[]; weakest: OutcomeGroup[] }[];
}

const JLPT_ORDER = ['N5', 'N4', 'N3', 'N2', 'N1', 'No level'];
const STYLE_ORDER = ['read', 'listen', 'produce', 'context'];
const STYLE_NAMES: Record<string, string> = { read: 'Read the word', listen: 'Listen', produce: 'English to Japanese', context: 'In its saved line' };
const STROKE_ORDER = ['1–5 strokes', '6–9 strokes', '10–13 strokes', '14 or more'];
const POS_ORDER = ['Nouns', 'Verbs', 'い-adjectives', 'な-adjectives', 'の-adjectives', 'Adverbs', 'Other'];

const jlptLabel = (level: number | null) => (level && level >= 1 && level <= 5 ? `N${level}` : 'No level');
const strokeLabel = (strokes: number) =>
  strokes <= 5 ? STROKE_ORDER[0] : strokes <= 9 ? STROKE_ORDER[1] : strokes <= 13 ? STROKE_ORDER[2] : STROKE_ORDER[3];

/**
 * A word's part of speech in the learner's terms: its class (words.conjugation) as the word's type line reads it
 * (utils/partOfSpeech.ts `wordType`: 普通 is a の-adjective, 暇 a な-adjective, 心配 a する verb), else its first sense.
 */
export function partOfSpeechLabel(sensesJson: string, conjugation: string | null = null): string {
  if (conjugation === 'adj-i' || conjugation === 'adj-ix') return 'い-adjectives';
  if (conjugation === 'adj-na') return 'な-adjectives';
  if (conjugation === 'adj-no') return 'の-adjectives';
  if (conjugation?.startsWith('v')) return 'Verbs';
  try {
    const pos = (JSON.parse(sensesJson) as { pos?: string[] }[])[0]?.pos ?? [];
    if (pos.some((p) => p === 'adv' || p === 'adv-to')) return 'Adverbs';
    if (pos.some((p) => p === 'n' || p.startsWith('n-'))) return 'Nouns';
  } catch {
    // An unreadable sense list is just "Other".
  }
  return 'Other';
}

/** The learning profile of `kind` over the last `days` days (the counted reviews of getCalibration, grouped). */
export async function getLearningProfile(kind: RetentionKind, days = 90, now: Date = new Date()): Promise<LearningProfile> {
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  const outcomes = await getOutcomes(kind, since);
  const overall = outcomes.length ? outcomes.filter((o) => o.remembered).length / outcomes.length : null;
  const ids = JSON.stringify([...new Set(outcomes.map((o) => o.item))]);
  const groups: LearningProfile['groups'] = [];
  const add = (title: string, found: OutcomeGroup[]) => {
    if (found.length > 1 && overall !== null) groups.push({ title, groups: found, weakest: weakest(found, overall) });
  };
  if (outcomes.length > 0 && (kind === 'writing' || kind === 'kanji')) {
    const rows = await getDatabase().getAllAsync<{ id: number; jlpt: number | null; stroke_count: number }>(
      'SELECT id, jlpt, stroke_count FROM kanji WHERE id IN (SELECT value FROM json_each(?))',
      ids,
    );
    const byId = new Map(rows.map((r) => [r.id, r]));
    add('By JLPT level', groupOutcomes(outcomes, (id) => (byId.has(id) ? jlptLabel(byId.get(id)!.jlpt) : null), JLPT_ORDER));
    add('By stroke count', groupOutcomes(outcomes, (id) => (byId.has(id) ? strokeLabel(byId.get(id)!.stroke_count) : null), STROKE_ORDER));
  } else if (outcomes.length > 0) {
    const rows = await getDatabase().getAllAsync<{ id: number; jlpt: number | null; senses: string; conjugation: string | null }>(
      'SELECT id, jlpt, senses, conjugation FROM words WHERE id IN (SELECT value FROM json_each(?))',
      ids,
    );
    const byId = new Map(rows.map((r) => [r.id, r]));
    add('By JLPT level', groupOutcomes(outcomes, (id) => (byId.has(id) ? jlptLabel(byId.get(id)!.jlpt) : null), JLPT_ORDER));
    add('By part of speech', groupOutcomes(outcomes, (id) => (byId.has(id) ? partOfSpeechLabel(byId.get(id)!.senses, byId.get(id)!.conjugation) : null), POS_ORDER));
  }
  if (kind !== 'writing') {
    add('By card style', groupOutcomesBy(outcomes, (o) => (o.style ? (STYLE_NAMES[o.style] ?? null) : null), STYLE_ORDER.map((s) => STYLE_NAMES[s])));
  }
  return {
    counted: outcomes.length,
    overall,
    maturity: byMaturity(outcomes),
    hint: kind === 'writing' ? hintEffect(outcomes) : null,
    groups,
  };
}
