import { createUserDataSnapshot, importUserDataFromJson } from './backup';
import type { BackupSnapshot } from './backupFormat';
import { replayFlashcardsAfterSync } from './flashcards';
import { mergeSnapshots } from './syncMerge';
import { replayWritingAfterSync } from './writing';

/**
 * This device's side of a sync: merges the other device's snapshot with this one's, stores the result
 * (replacing the user data, as a restore does) and replays every memory from the merged review log.
 * Returns the merged snapshot, which the other device applies in turn: both end up the same.
 */
export async function mergeAndApply(remote: BackupSnapshot): Promise<BackupSnapshot> {
  const local = await createUserDataSnapshot();
  let merged = mergeSnapshots(local, remote);
  // Something changed here while merging (a word marked known, a note saved): merge it in too, right
  // before applying, so it isn't overwritten. Merging is idempotent, so this only adds the change.
  const now = await createUserDataSnapshot();
  if (JSON.stringify({ ...now, exportedAt: '' }) !== JSON.stringify({ ...local, exportedAt: '' })) {
    merged = mergeSnapshots(now, merged);
  }
  await importUserDataFromJson(JSON.stringify(merged), { fromSync: true });
  await replayWritingAfterSync();
  await replayFlashcardsAfterSync();
  return createUserDataSnapshot();
}
