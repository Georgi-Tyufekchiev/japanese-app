import { createUserDataSnapshot, importUserDataFromJson } from './backup';
import type { BackupSnapshot } from './backupFormat';
import { rebuildFlashcardMemory, replayFlashcardsAfterSync } from './flashcards';
import { mergeSnapshots } from './syncMerge';
import { rebuildWritingMemory, replayWritingAfterSync } from './writing';

/**
 * This device's side of a sync: merges the other device's snapshot with this one's, stores the result
 * (replacing the user data, as a restore does) and replays every memory from the merged review log.
 * Returns the merged snapshot, which the other device applies in turn: both end up the same.
 */
export async function mergeAndApply(remote: BackupSnapshot): Promise<BackupSnapshot> {
  // The local data is read inside the import's transaction, right before it is replaced: a change made here while
  // the sync ran (a word marked known, a note saved) is merged in, not overwritten.
  await importUserDataFromJson(JSON.stringify(remote), {
    fromSync: true,
    mergeWithLocal: (local) => mergeSnapshots(local, remote),
  });
  await replayWritingAfterSync();
  await replayFlashcardsAfterSync();
  // Rows that came without a memory (a pre-FSRS backup merged as a file) and too few logged reviews to replay get
  // one now, as a restore does; the others already have theirs.
  await rebuildWritingMemory();
  await rebuildFlashcardMemory();
  return createUserDataSnapshot();
}
