import { createUserDataSnapshot, importUserDataSnapshot, readUserData } from './backup';
import type { BackupSnapshot } from './backupFormat';
import { getDatabase } from './connection';
import type { Database } from './dbTypes';
import { addPaidAnswersIn } from './explanations';
import { addLikedLinesIn } from './likedLines';
import { addSongClipsIn } from './songClips';
import { rebuildFlashcardMemoryIn, replayFlashcardsIn } from './flashcards';
import { takeMemoriesToReplay } from './memoryReplay';
import { addListWordsToMyWordsIn } from './myWords';
import { applySnapshotDiff } from './syncDiff';
import { mergeSnapshots } from './syncMerge';
import {
  prunedBefore,
  pruneTombstonesIn,
  resurrectionRisk,
  StaleDataError,
  tombstoneCutoff,
  withoutPrunableTombstones,
} from './tombstonePruning';
import { runInTransactionAsync } from './transaction';
import { DictionaryRefs } from './dictionaryRefs';
import { rebuildWritingMemoryIn, replayWritingIn } from './writing';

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

export interface MergeOptions {
  /** Runs before anything is written (the caller's safety copy); not at all when the merge brings nothing new. */
  beforeApply?: () => Promise<void>;
  /**
   * How the merge is stored: `diff` (the default) changes only the rows that differ and replays only the kanji and
   * cards they touch (services/db/syncDiff.ts); `replace` rewrites every user table and replays every memory, as a
   * restore does. `diff` falls back to `replace` if it fails; the tests run both and compare them.
   */
  store?: 'diff' | 'replace';
  /** Whether a failed diff falls back to `replace` (the default); the tests turn it off to see the diff fail. */
  fallback?: boolean;
  /** The clock of the tombstone horizon (services/db/tombstonePruning.ts). */
  now?: Date;
}

/**
 * This device's side of a sync: merges the other device's snapshot with this one's, stores the result and replays the
 * memories from the merged review log. Returns the merged snapshot, which the other device applies in turn: both end
 * up the same.
 *
 * When the other side brings nothing new (the merge equals this device's data merged with itself: the merge sorts,
 * so the raw snapshot is not comparable; tombstones pruned at once aside), nothing is written, not even `beforeApply`
 * (the caller's safety copy): most syncs are the second half of a round, or a device coming to the front with nothing
 * changed. A merge that could bring back something deleted before a tombstone was pruned is refused before anything
 * is written (`StaleDataError`).
 */
export async function mergeAndApply(remote: BackupSnapshot, options: MergeOptions = {}): Promise<BackupSnapshot> {
  return (await mergeAndApplyWithLocal(remote, options)).merged;
}

/** `mergeAndApply`, also giving this device's data from before the merge (Merge a file counts the reviews it added). */
export async function mergeAndApplyWithLocal(
  remote: BackupSnapshot,
  { beforeApply, store = 'diff', fallback = true, now = new Date() }: MergeOptions = {},
): Promise<AppliedMerge> {
  const local = await createUserDataSnapshot();
  const merged = mergeSnapshots(local, remote);
  const cutoff = tombstoneCutoff(now);
  const supplemental = hasSupplementalData(remote);
  if (!supplemental && sameData(withoutPrunableTombstones(merged, cutoff), withoutPrunableTombstones(mergeSnapshots(local, local), cutoff))) {
    return { merged, local };
  }
  if (resurrectionRisk(local, merged).length > 0) throw new StaleDataError(prunedBefore(local)!);

  await beforeApply?.();
  if (store === 'diff') {
    try {
      await applyDiff(remote, local, merged, now);
    } catch (error) {
      if (!fallback) throw error;
      // Nothing of the diff stayed (its transaction rolled back): store the merge as a restore does instead.
      await applyReplace(remote, local, merged, now);
    }
  } else {
    await applyReplace(remote, local, merged, now);
  }
  return { merged: await createUserDataSnapshot(), local };
}

const hasSupplementalData = (snapshot: BackupSnapshot) =>
  !!(snapshot.explanations?.length || snapshot.followUps?.length || snapshot.likedLines?.length || snapshot.songClips?.length || snapshot.hiddenClips?.length);

async function addSupplementalIn(txn: Database, remote: BackupSnapshot): Promise<void> {
  await addPaidAnswersIn(txn, remote);
  await addLikedLinesIn(txn, remote.likedLines);
  await addSongClipsIn(txn, remote);
}

/**
 * What to store: `merged`, unless this device's data changed while the sync ran (a word marked known, a note saved).
 * Then the data read inside the transaction, right before it is changed, is merged again, so that change is kept.
 */
const mergeWithCurrent = (current: BackupSnapshot, local: BackupSnapshot, merged: BackupSnapshot, remote: BackupSnapshot) =>
  sameData(current, local) ? merged : mergeSnapshots(current, remote);

/** Every user table rewritten (a restore's import), then every memory replayed: the diff's reference and fallback. */
async function applyReplace(remote: BackupSnapshot, local: BackupSnapshot, merged: BackupSnapshot, now: Date): Promise<void> {
  // The remote snapshot is checked already: it goes in as it is, not through JSON again.
  await importUserDataSnapshot(remote, {
    fromSync: true,
    mergeWithLocal: (current) => mergeWithCurrent(current, local, merged, remote),
    afterReplace: async (txn) => {
      await addSupplementalIn(txn, remote);
      await replayWritingIn(txn, 'all');
      await replayFlashcardsIn(txn, 'all');
      await takeMemoriesToReplay(txn);
      await rebuildWritingMemoryIn(txn);
      await rebuildFlashcardMemoryIn(txn);
      await pruneTombstonesIn(txn, now);
    },
  });
}

/**
 * Only what differs, in one transaction: the rows that changed (`applySnapshotDiff`), then the memories of the kanji
 * and cards they touch. The same end state as `applyReplace` (`syncDiff.integration.test.js`).
 */
async function applyDiff(remote: BackupSnapshot, local: BackupSnapshot, merged: BackupSnapshot, now: Date): Promise<void> {
  const db = getDatabase();
  const refs = new DictionaryRefs();
  await refs.check(db, [local, remote]);
  await runInTransactionAsync(db, async (txn) => {
    await addSupplementalIn(txn, remote);
    // Every memory is replayed when one may not be its log's (a retention changed, a restore since the last sync).
    const replayAll = await takeMemoriesToReplay(txn);
    const current = await readUserData(txn);
    const target = mergeWithCurrent(current.snapshot, local, merged, remote);
    if (target !== merged) await refs.check(txn, [current.snapshot]);
    const applied = await applySnapshotDiff(txn, current, target, remote, refs);
    // As the import does: words in a list join My words, unless the learner took them out.
    await addListWordsToMyWordsIn(txn);
    await replayWritingIn(txn, replayAll ? 'all' : applied.writing);
    await replayFlashcardsIn(txn, replayAll ? 'all' : applied.cards);
    await rebuildWritingMemoryIn(txn);
    await rebuildFlashcardMemoryIn(txn);
    await pruneTombstonesIn(txn, now);
  });
}
