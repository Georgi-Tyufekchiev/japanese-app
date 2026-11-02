import { isFsrsParameters } from '@/services/srs/fsrs';

import { getDatabase } from './connection';
import { readSettingObject, writeSettingObject } from './settings';

/**
 * Optimized FSRS parameters, one set for writing reviews and one for flashcards (recalling how to write a
 * kanji and recognising it are different skills). They are computed on the PC from a backup by
 * `npm run fsrs:optimize` (docs/fsrs-optimization.md) and loaded here from the file it writes. Until then
 * both use FSRS's default parameters.
 */
export type FsrsKind = 'writing' | 'flashcards';

export const FSRS_KINDS: readonly FsrsKind[] = ['writing', 'flashcards'];

export interface OptimizedParameters {
  parameters: number[];
  /** When the optimizer ran (ISO). */
  optimizedAt: string;
  /** Reviews it learned from. */
  reviews: number;
}

export type FsrsParameterSettings = Record<FsrsKind, OptimizedParameters | null>;

/** The file `npm run fsrs:optimize` writes. */
export const FSRS_PARAMETERS_FORMAT = 'kanjiapp-fsrs-parameters';

const SETTINGS_KEY = 'fsrs';

export function parseOptimized(value: unknown): OptimizedParameters | null {
  if (typeof value !== 'object' || value === null) return null;
  const entry = value as Record<string, unknown>;
  if (!isFsrsParameters(entry.parameters)) return null;
  return {
    parameters: entry.parameters,
    optimizedAt: typeof entry.optimizedAt === 'string' ? entry.optimizedAt : '',
    reviews: typeof entry.reviews === 'number' ? entry.reviews : 0,
  };
}

export async function getFsrsParameters(): Promise<FsrsParameterSettings> {
  const stored = await readSettingObject(SETTINGS_KEY);
  return { writing: parseOptimized(stored.writing), flashcards: parseOptimized(stored.flashcards) };
}

/** The parameters reviews of `kind` are scheduled with: optimized ones, or null for the defaults. */
export async function parametersFor(kind: FsrsKind): Promise<number[] | null> {
  return (await getFsrsParameters())[kind]?.parameters ?? null;
}

/** Reviews logged since `kind`'s parameters were optimized (all of them while on the defaults). */
export async function reviewsSinceOptimized(kind: FsrsKind): Promise<number> {
  const since = (await getFsrsParameters())[kind]?.optimizedAt ?? '';
  const row = await getDatabase().getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM review_log WHERE mode = ? AND reviewed_at > ?',
    kind === 'writing' ? 'writing' : 'flashcard',
    since,
  );
  return row?.count ?? 0;
}

/** What retention is measured for: writing reviews, kanji cards, word cards, English -> Japanese cards (each remembered its own way). */
export type RetentionKind = 'writing' | 'kanji' | 'word' | 'production';

/** Measured retention is shown once this many reviews count. */
export const MEASURED_RETENTION_MIN = 100;

const RETENTION_FILTER: Record<RetentionKind, string> = {
  writing: "r.mode = 'writing'",
  kanji: "r.mode = 'flashcard' AND r.kanji_id IS NOT NULL",
  word: "r.mode = 'flashcard' AND r.word_id IS NOT NULL",
  production: "r.mode = 'produce'",
};

/**
 * How often the learner really remembered, over the last `days` days: of the graded reviews (not practice) that came
 * on a later day than the item's previous review, the share that wasn't a miss. First reviews and the same day's
 * repeats after Again are left out: they say nothing about memory over time. Compare it with the desired retention.
 */
export async function getMeasuredRetention(
  kind: RetentionKind,
  days = 90,
  now: Date = new Date(),
): Promise<{ counted: number; rate: number | null }> {
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  const row = await getDatabase().getFirstAsync<{ counted: number; remembered: number | null }>(
    `SELECT COUNT(*) AS counted,
            SUM(CASE WHEN (mode = 'writing' AND grade > 0) OR (mode IN ('flashcard', 'produce') AND grade >= 3) THEN 1 ELSE 0 END) AS remembered
       FROM (SELECT r.mode, r.grade, r.practice, r.reviewed_at,
                    LAG(date(r.reviewed_at, 'localtime')) OVER (
                      PARTITION BY r.mode, r.kanji_id, r.word_id ORDER BY r.reviewed_at, r.id
                    ) AS previous_day
               FROM review_log r
              WHERE ${RETENTION_FILTER[kind]})
      WHERE previous_day IS NOT NULL AND previous_day < date(reviewed_at, 'localtime')
        AND practice = 0 AND reviewed_at >= ?`,
    since,
  );
  const counted = row?.counted ?? 0;
  return { counted, rate: counted > 0 ? (row?.remembered ?? 0) / counted : null };
}

/** Stores the parameter sets (loading and resetting live in fsrsParameterLoading.ts). */
export async function saveFsrsParameters(settings: FsrsParameterSettings): Promise<void> {
  await writeSettingObject(SETTINGS_KEY, settings);
}
