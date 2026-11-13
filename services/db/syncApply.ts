import { createUserDataSnapshot, importUserDataFromJson } from './backup';
import type { BackupSnapshot } from './backupFormat';
import { rebuildFlashcardMemory, replayFlashcardsAfterSync } from './flashcards';
import { mergeSnapshots } from './syncMerge';
import { rebuildWritingMemory, replayWritingAfterSync } from './writing';

/** The data of two snapshots, the time they were made aside. */
function sameData(a: BackupSnapshot, b: BackupSnapshot): boolean {
  return JSON.stringify({ ...a, exportedAt: '' }) === JSON.stringify({ ...b, exportedAt: '' });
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
  { beforeApply }: { beforeApply?: () => Promise<void> } = {},
): Promise<BackupSnapshot> {
  const local = await createUserDataSnapshot();
  const merged = mergeSnapshots(local, remote);
  if (sameData(merged, mergeSnapshots(local, local))) return merged;

  await beforeApply?.();
  // The local data is read again inside the import's transaction, right before it is replaced: a change made here while
  // the sync ran (a word marked known, a note saved) is merged in, not overwritten.
  await importUserDataFromJson(JSON.stringify(remote), {
    fromSync: true,
    mergeWithLocal: (current) => mergeSnapshots(current, remote),
  });
  await replayWritingAfterSync();
  await replayFlashcardsAfterSync();
  // Rows that came without a memory (a pre-FSRS backup merged as a file) and too few logged reviews to replay get
  // one now, as a restore does; the others already have theirs.
  await rebuildWritingMemory();
  await rebuildFlashcardMemory();
  return createUserDataSnapshot();
}
