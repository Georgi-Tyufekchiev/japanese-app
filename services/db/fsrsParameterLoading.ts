import { File } from 'expo-file-system';

import { rebuildFlashcardMemory } from './flashcards';
import {
  FSRS_KINDS,
  FSRS_PARAMETERS_FORMAT,
  getFsrsParameters,
  parseOptimized,
  saveFsrsParameters,
  type FsrsKind,
} from './fsrsParameters';
import { rebuildWritingMemory } from './writing';

/**
 * Loading optimized FSRS parameters (or going back to the defaults) and recomputing every memory with them.
 * Kept apart from fsrsParameters.ts, which the schedulers read, so the modules don't import each other.
 */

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
  await saveFsrsParameters(current);
  await recomputeMemories(loaded);
  return loaded;
}

/** Back to FSRS's default parameters for `kind`; memories are recomputed with them. */
export async function resetFsrsParameters(kind: FsrsKind): Promise<void> {
  const current = await getFsrsParameters();
  current[kind] = null;
  await saveFsrsParameters(current);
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
