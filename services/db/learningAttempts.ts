import { localDayBounds, localDateString } from '@/services/srs/dates';
import { GRAMMAR_PATTERNS, canonicalPatternId } from '@/utils/grammarPatterns';
import { getDatabase } from './connection';

export type LearningAttempt = {
  token: string;
  day: string;
  feature: string;
  correct: boolean;
  firstOfDay: boolean;
  practice: boolean;
  durationMs: number | null;
  durationLong: boolean;
  durationInvalid: boolean;
  hintUsed: boolean | null;
  pattern?: string;
};
export interface LearningAttemptsReport {
  window: { startDay: string; endDay: string; days: 14 };
  definitions: Record<string, string>;
  attempts: LearningAttempt[];
  metrics: {
    featureCounts: Record<string, { attempts: number; correct: number; items: number }>;
    retention: Record<'1' | '3' | '7', { retained: number; eligible: number; rate: number | null }>;
    recurringMisses: { count: number; eligibleMisses: number; rate: number | null };
    recoveredAfterMiss: { count: number; eligibleMisses: number; rate: number | null };
    misses: number;
  };
}
type Row = {
  feature: string;
  key: string;
  pattern_id: string | null;
  correct: number;
  at: string;
  duration_ms: number | null;
  hint_used: number | null;
  practice: number;
  id: number;
};

/** Offline, privacy-safe summary of graded answers in the last 14 local calendar days. */
export async function getLearningAttempts(now: Date): Promise<LearningAttemptsReport> {
  const endDay = localDateString(now);
  const startDay = localDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13));
  const start = localDayBounds(startDay).start;
  const end = now.toISOString();
  const rows = await getDatabase().getAllAsync<Row>(
    `SELECT feature, item_key AS key, pattern_id, correct, at, duration_ms, hint_used, practice, id FROM (
       SELECT mode AS feature,
              CASE WHEN mode = 'writing' THEN 'kanji:' || kanji_id ELSE (CASE WHEN kanji_id IS NOT NULL THEN 'kanji:' || kanji_id ELSE 'word:' || word_id END) END AS item_key,
              NULL AS pattern_id,
              CASE WHEN mode = 'writing' THEN grade > 0 ELSE grade >= 3 END AS correct,
              reviewed_at AS at, duration_ms, hint_used, practice, id
         FROM review_log WHERE practice = 0 AND mode IN ('flashcard','produce','writing') AND reviewed_at >= ? AND reviewed_at <= ?
       UNION ALL
       SELECT format AS feature,
              CASE WHEN format = 'grammar' THEN 'grammar:' || pattern_id
                   ELSE format || ':' || CASE WHEN kanji_id IS NOT NULL THEN 'kanji:' || kanji_id ELSE 'word:' || word_id END END,
              pattern_id, correct, answered_at, NULL, NULL, 1, id FROM practice_log
        WHERE format IN ('reading','listening','cloze','compounds','grammar','song') AND answered_at >= ? AND answered_at <= ?
     ) ORDER BY at, id`,
    start,
    end,
    start,
    end,
  );
  const grouped = new Map<string, { row: Row; day: string; pattern?: string }[]>();
  for (const row of rows) {
    const instant = new Date(row.at);
    if (!Number.isFinite(instant.getTime()) || instant > now) continue;
    const day = localDateString(instant);
    const pattern = row.feature === 'grammar' && row.pattern_id ? canonicalPatternId(row.pattern_id) : undefined;
    const key = `${row.feature}\u0000${row.feature === 'grammar' ? (pattern ?? row.key) : row.key}`;
    const list = grouped.get(key) ?? [];
    list.push({ row, day, ...(pattern && GRAMMAR_PATTERNS.some((p) => p.id === pattern) ? { pattern } : {}) });
    grouped.set(key, list);
  }
  const attempts: LearningAttempt[] = [];
  const seriesByItem: { day: string; correct: boolean; attempts: number }[][] = [];
  const featureCounts: LearningAttemptsReport['metrics']['featureCounts'] = {};
  let tokenN = 0;
  for (const history of grouped.values()) {
    const token = `item-${++tokenN}`;
    const seen = new Set<string>();
    const series: { day: string; correct: boolean; attempts: number }[] = [];
    for (const h of history) {
      const firstOfDay = !seen.has(h.day);
      seen.add(h.day);
      if (firstOfDay) series.push({ day: h.day, correct: Boolean(h.row.correct), attempts: 1 });
      else series[series.length - 1].attempts++;
      const rawDuration = h.row.duration_ms;
      attempts.push({
        token,
        day: h.day,
        feature: h.row.feature,
        correct: Boolean(h.row.correct),
        firstOfDay,
        practice: Boolean(h.row.practice),
        durationMs:
          typeof rawDuration === 'number' && Number.isFinite(rawDuration) && rawDuration >= 0 ? rawDuration : null,
        durationLong: typeof rawDuration === 'number' && rawDuration > 120_000,
        durationInvalid:
          rawDuration !== null && (typeof rawDuration !== 'number' || !Number.isFinite(rawDuration) || rawDuration < 0),
        hintUsed: h.row.feature === 'writing' ? Boolean(h.row.hint_used) : null,
        ...(h.pattern ? { pattern: h.pattern } : {}),
      });
      const stat = (featureCounts[h.row.feature] ??= { attempts: 0, correct: 0, items: 0 });
      stat.attempts++;
      if (h.row.correct) stat.correct++;
    }
    seriesByItem.push(series);
    if (history.length) featureCounts[history[0].row.feature].items++;
  }
  attempts.sort((a, b) => a.day.localeCompare(b.day) || a.token.localeCompare(b.token));
  const retention = {
    '1': { retained: 0, eligible: 0, rate: null as number | null },
    '3': { retained: 0, eligible: 0, rate: null as number | null },
    '7': { retained: 0, eligible: 0, rate: null as number | null },
  };
  let misses = 0,
    recurring = 0,
    recovered = 0,
    missesWithPrior = 0,
    missesWithFollowup = 0;
  for (const series of seriesByItem)
    for (let i = 0; i < series.length; i++) {
      const a = series[i];
      if (!a.correct) {
        misses++;
        if (i > 0) {
          missesWithPrior++;
          if (series.slice(0, i).some((x) => !x.correct)) recurring++;
        }
        if (series.slice(i + 1).length) {
          missesWithFollowup++;
          if (series.slice(i + 1).some((x) => x.correct)) recovered++;
        }
      }
      if (!a.correct) continue;
      // Same-day retries can change the learner's state after the first answer. Do not
      // report later success as uninterrupted retention from that day.
      if (a.attempts > 1) continue;
      for (const gap of [1, 3, 7] as const) {
        const target = new Date(`${a.day}T12:00:00`);
        target.setDate(target.getDate() + gap);
        const observed = series.find((x) => x.day === localDateString(target));
        if (observed && series[i + 1] === observed) {
          const m = retention[String(gap) as '1' | '3' | '7'];
          m.eligible++;
          if (observed.correct) m.retained++;
        }
      }
    }
  for (const v of Object.values(retention)) v.rate = v.eligible ? v.retained / v.eligible : null;
  return {
    window: { startDay, endDay, days: 14 },
    definitions: {
      attempts: 'All graded attempts in the 14-day local window; firstOfDay marks the first item attempt that day.',
      item: 'Item token is report-local and correlates attempts for the same feature and item. Source identifiers never leave this function.',
      correct:
        'Practice answers use their correct flag; writing review grades above zero pass, flashcard and production grades of 3 or more pass. Practice-flagged review rows are excluded.',
      retention:
        'For 1, 3 or 7 local days, a successful day with no same-day retries followed by the next first-of-day attempt exactly that many days later, with no attempt between. Eligible counts observed pairs.',
      recurringMisses:
        'Count / eligible missed first-of-day attempts with an earlier first-of-day attempt in the window; recurring means an earlier miss.',
      recoveredAfterMiss:
        'Count / eligible missed first-of-day attempts with a later first-of-day attempt in the window; recovered means a later success.',
      featureCounts: 'Counts all attempts and correct attempts; items is distinct item tokens.',
      duration:
        'Review-log duration_ms is included when nonnegative and finite; durationLong flags values above 120 seconds, durationInvalid flags malformed or negative values. Practice-log answers have no duration.',
      hintUsed: 'Writing hint flag when logged; null for other features.',
    },
    attempts,
    metrics: {
      featureCounts,
      retention,
      misses,
      recurringMisses: {
        count: recurring,
        eligibleMisses: missesWithPrior,
        rate: missesWithPrior ? recurring / missesWithPrior : null,
      },
      recoveredAfterMiss: {
        count: recovered,
        eligibleMisses: missesWithFollowup,
        rate: missesWithFollowup ? recovered / missesWithFollowup : null,
      },
    },
  };
}
