import { createUserDataSnapshot, importUserDataSnapshot } from './backup';
import type { BackupSnapshot } from './backupFormat';
import { rebuildFlashcardMemory, replayFlashcardsAfterSync } from './flashcards';
import { mergeSnapshots } from './syncMerge';
import { rebuildWritingMemory, replayWritingAfterSync } from './writing';

/**
 * Whether two JSON values would serialize the same (`JSON.stringify` equality, without building the strings): an
 * object's keys holding `undefined` count as missing, as they do in JSON. Stops at the first difference.
 */
function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) if (!sameJson(a[i] ?? null, b[i] ?? null)) return false;
    return true;
  }
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const keys = (o: Record<string, unknown>) => Object.keys(o).filter((key) => o[key] !== undefined);
  const xKeys = keys(x);
  const yKeys = keys(y);
  if (xKeys.length !== yKeys.length) return false;
  // Key order matters to JSON.stringify; the snapshots here are built by the same code, so it is the same.
  for (let i = 0; i < xKeys.length; i += 1) {
    if (xKeys[i] !== yKeys[i] || !sameJson(x[xKeys[i]], y[yKeys[i]])) return false;
  }
  return true;
}

/** The data of two snapshots, the time they were made aside. */
export function sameData(a: BackupSnapshot, b: BackupSnapshot): boolean {
  return sameJson({ ...a, exportedAt: '' }, { ...b, exportedAt: '' });
}

/** What `mergeAndApplyWithLocal` returns: the merged snapshot and this device's data as it was before. */
export interface AppliedMerge {
  merged: BackupSnapshot;
  local: BackupSnapshot;
}

/**
 * This device's side of a sync: merges the other device's snapshot with this one's, stores the result
 * (replacing the user data, as a restore does) and replays every memory from the merged review log.
 * Returns the merged snapshot, which the other device applies in turn: both end up the same.
 *
 * When the other side brings nothing new (the merge equals this device's data merged with itself: the merge sorts,
 * so the raw snapshot is not comparable), nothing is written, not even `beforeApply` (the caller's safety copy):
 * most syncs are the second half of a round, or a device coming to the front with nothing changed.
 */
export async function mergeAndApply(
  remote: BackupSnapshot,
  options: { beforeApply?: () => Promise<void> } = {},
): Promise<BackupSnapshot> {
  return (await mergeAndApplyWithLocal(remote, options)).merged;
}

/** `mergeAndApply`, also giving this device's data from before the merge (Merge a file counts the reviews it added). */
export async function mergeAndApplyWithLocal(
  remote: BackupSnapshot,
  { beforeApply }: { beforeApply?: () => Promise<void> } = {},
): Promise<AppliedMerge> {
  const local = await createUserDataSnapshot();
  const merged = mergeSnapshots(local, remote);
  if (sameData(merged, mergeSnapshots(local, local))) return { merged, local };

  await beforeApply?.();
  // The local data is read again inside the import's transaction, right before it is replaced: a change made here while
  // the sync ran (a word marked known, a note saved) is merged in, not overwritten. Unchanged, the merge made above is
  // the one to store. The remote snapshot is checked already: it goes in as it is, not through JSON again.
  await importUserDataSnapshot(remote, {
    fromSync: true,
    mergeWithLocal: (current) => (sameData(current, local) ? merged : mergeSnapshots(current, remote)),
  });
  await replayWritingAfterSync();
  await replayFlashcardsAfterSync();
  // Rows that came without a memory (a pre-FSRS backup merged as a file) and too few logged reviews to replay get
  // one now, as a restore does; the others already have theirs.
  await rebuildWritingMemory();
  await rebuildFlashcardMemory();
  return { merged: await createUserDataSnapshot(), local };
}
