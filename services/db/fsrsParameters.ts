import { File } from 'expo-file-system';

import { isFsrsParameters } from '@/services/srs/fsrs';

import { getDatabase } from './database';
import { rebuildFlashcardMemory } from './flashcards';
import { readSettingObject, writeSettingObject } from './settings';
import { rebuildWritingMemory } from './writing';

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

function parseOptimized(value: unknown): OptimizedParameters | null {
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

/**
 * Reads a parameters file from `npm run fsrs:optimize` and stores the sets it holds; every memory is then
 * recomputed from its review history with them (due dates stay). Returns which kinds were loaded.
 */
export async function loadFsrsParametersFromJson(json: string): Promise<FsrsKind[]> {
  let root: unknown;
  try {
    root = JSON.parse(json);
  } catch {
    throw new Error('This file is not JSON.');
  }
  const file = root as Record<string, unknown> | null;
  if (!file || file.format !== FSRS_PARAMETERS_FORMAT) {
    throw new Error('This is not a parameters file from npm run fsrs:optimize.');
  }
  const current = await getFsrsParameters();
  const loaded: FsrsKind[] = [];
  for (const kind of FSRS_KINDS) {
    const entry = parseOptimized(file[kind]);
    if (!entry) continue;
    current[kind] = entry;
    loaded.push(kind);
  }
  if (loaded.length === 0) throw new Error('The file has no parameters (too few reviews to optimize?).');
  await writeSettingObject(SETTINGS_KEY, current);
  await recomputeMemories(loaded);
  return loaded;
}

/** Back to FSRS's default parameters for `kind`; memories are recomputed with them. */
export async function resetFsrsParameters(kind: FsrsKind): Promise<void> {
  const current = await getFsrsParameters();
  current[kind] = null;
  await writeSettingObject(SETTINGS_KEY, current);
  await recomputeMemories([kind]);
}

/** Opens the iOS document picker for a parameters file. Null if the user cancels. */
export async function pickAndLoadFsrsParameters(): Promise<FsrsKind[] | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json'] });
  if (picked.canceled) return null;
  return loadFsrsParametersFromJson(await picked.result.text());
}

async function recomputeMemories(kinds: readonly FsrsKind[]): Promise<void> {
  if (kinds.includes('flashcards')) await rebuildFlashcardMemory({ recompute: true });
  if (kinds.includes('writing')) await rebuildWritingMemory({ recompute: true });
}
