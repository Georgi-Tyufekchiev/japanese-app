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

/** Stores the parameter sets (loading and resetting live in fsrsParameterLoading.ts). */
export async function saveFsrsParameters(settings: FsrsParameterSettings): Promise<void> {
  await writeSettingObject(SETTINGS_KEY, settings);
}
