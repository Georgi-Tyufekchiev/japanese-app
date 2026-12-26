import { addLocalDays, localDateString } from '@/services/srs/dates';
import { canonicalPatternId } from '@/utils/grammarPatterns';

import { getDatabase } from './connection';

export interface GrammarRetention {
  misses: number;
  lastMissDay: string | null;
  /** Distinct local days answered correctly since the last miss. */
  days: number;
  /** Outcome of the most recent answer. */
  lastCorrect: boolean;
  /** Local calendar date of the most recent answer (YYYY-MM-DD). */
  lastDay: string;
  /** Suggested local revisit date (YYYY-MM-DD). */
  revisitDay: string;
  /** Describes recorded practice only, not proficiency. */
  label: string;
}

interface AnswerRow {
  pattern_id: string;
  correct: number;
  answered_at: string;
}

/** An offline, low-pressure revisit cue derived only from grammar practice answers. */
export async function getGrammarRetention(now: Date = new Date()): Promise<Map<string, GrammarRetention>> {
  const rows = await getDatabase().getAllAsync<AnswerRow>(
    "SELECT pattern_id, correct, answered_at FROM practice_log WHERE format = 'grammar' AND pattern_id IS NOT NULL AND answered_at <= ? ORDER BY answered_at, id",
    now.toISOString(),
  );
  // Walk in answer order, including id for ties. A correction starts a new streak
  // even when a rapid retry has the same timestamp as the miss.
  const result = new Map<string, GrammarRetention>();
  const intervals = [1, 3, 7, 14, 30];
  for (const row of rows) {
    const id = canonicalPatternId(row.pattern_id);
    const previous = result.get(id);
    const date = new Date(row.answered_at);
    if (!Number.isFinite(date.getTime()) || date > now) continue;
    const lastDay = localDateString(date);
    const lastCorrect = row.correct === 1;
    const before = previous?.days ?? 0;
    const days = !lastCorrect ? 0 : previous?.lastCorrect && previous.lastDay === lastDay ? before : before + 1;
    const interval = intervals[Math.min(Math.max(0, days - 1), intervals.length - 1)];
    result.set(id, {
      misses: (previous?.misses ?? 0) + (lastCorrect ? 0 : 1),
      lastMissDay: lastCorrect ? previous?.lastMissDay ?? null : lastDay,
      days, lastCorrect, lastDay,
      revisitDay: addLocalDays(date, interval),
      label: lastCorrect ? `Correct on ${days} ${days === 1 ? 'day' : 'days'}` : 'Worth another look',
    });
  }
  return result;
}
