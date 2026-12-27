import type { BackupSnapshot } from './backupFormat';
import { getDatabase } from './connection';
import type { Database } from './dbTypes';
import { recordDeletion, tombstoneKey } from './tombstones';
import { runInTransactionAsync } from './transaction';

/**
 * Tombstones don't grow forever (docs/sync.md, "Deletions"): one older than `TOMBSTONE_HORIZON_DAYS` is removed on this
 * device, at launch and after a sync applies, never in the merge (`mergeSnapshots` stays pure and timeless). Kept for
 * good: a Back to New (`writing`: where the kanji's replay starts, `writingResetAtSql`), a Known mark taken back
 * (`wordState`: a mark is one row a word, rarely undone, so there are few) and a word taken out of My words while it is
 * still in a list (`addListWordsToMyWordsIn` would add it back). The newest removed tombstone's time is kept
 * as the `pruned` marker, which travels with the data; a merge that would bring back an item older than it is refused
 * (`resurrectionRisk`): its deletion may be one that is gone.
 */

/** How long a deletion is remembered: a year, so a device or file a year out of date is the only way back for one. */
export const TOMBSTONE_HORIZON_DAYS = 365;

/** The marker's key (entity `pruned`). */
export const PRUNED_KEY = 'tombstones';

const DAY_MS = 86_400_000;

/** Tombstones deleted before this instant (ISO) may be pruned at `now`. */
export const tombstoneCutoff = (now: Date): string => new Date(now.getTime() - TOMBSTONE_HORIZON_DAYS * DAY_MS).toISOString();

/** SQL over `sync_tombstones t`, bound to the cutoff: the tombstones pruning removes. Keep `isPrunable` the same. */
const PRUNABLE_SQL = `t.deleted_at < ? AND t.entity NOT IN ('writing', 'wordState', 'pruned', 'listRename', 'readded')
  AND NOT (t.entity = 'myWord' AND EXISTS (SELECT 1 FROM word_list_items i WHERE CAST(i.word_id AS TEXT) = t.key))`;

// `listRename` and `readded` are no deletions: pruning one would raise the floor of what a merge refuses.
const KEPT: ReadonlySet<string> = new Set(['writing', 'wordState', 'pruned', 'listRename', 'readded']);

/** Whether pruning removes `t`; `listWords` are the words in a list (as text, the `myWord` key). `PRUNABLE_SQL` in JS. */
function isPrunable(t: BackupSnapshot['tombstones'][number], cutoff: string, listWords: ReadonlySet<string>): boolean {
  return t.deletedAt < cutoff && !KEPT.has(t.entity) && !(t.entity === 'myWord' && listWords.has(t.key));
}

/** `snapshot` without the tombstones pruning would remove at once (the sync's "nothing new" check ignores them). */
export function withoutPrunableTombstones(snapshot: BackupSnapshot, cutoff: string): BackupSnapshot {
  const listWords = new Set(snapshot.customLists.flatMap((l) => l.words.map(String)));
  if (!snapshot.tombstones.some((t) => isPrunable(t, cutoff, listWords))) return snapshot;
  return { ...snapshot, tombstones: snapshot.tombstones.filter((t) => !isPrunable(t, cutoff, listWords)) };
}

/** Prunes inside a transaction the caller runs (a sync's). Returns how many tombstones went. */
export async function pruneTombstonesIn(txn: Database, now: Date = new Date()): Promise<number> {
  const cutoff = tombstoneCutoff(now);
  const found = await txn.getFirstAsync<{ count: number; latest: string | null }>(
    `SELECT COUNT(*) AS count, MAX(t.deleted_at) AS latest FROM sync_tombstones t WHERE ${PRUNABLE_SQL}`,
    cutoff,
  );
  if (!found?.count || !found.latest) return 0;
  await recordDeletion(txn, 'pruned', PRUNED_KEY, found.latest);
  await txn.runAsync(`DELETE FROM sync_tombstones AS t WHERE ${PRUNABLE_SQL}`, cutoff);
  return found.count;
}

/** At launch: prunes when anything is old enough (one read otherwise). */
export async function pruneTombstones(now: Date = new Date()): Promise<number> {
  const db = getDatabase();
  const found = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM sync_tombstones t WHERE ${PRUNABLE_SQL}`,
    tombstoneCutoff(now),
  );
  if (!found?.count) return 0;
  return runInTransactionAsync(db, (txn) => pruneTombstonesIn(txn, now));
}

/** When the newest pruned tombstone was deleted, as `snapshot` holds it, or null if nothing was ever pruned. */
export function prunedBefore(snapshot: Pick<BackupSnapshot, 'tombstones'>): string | null {
  return snapshot.tombstones.find((t) => t.entity === 'pruned' && t.key === PRUNED_KEY)?.deletedAt ?? null;
}

/**
 * What `merged` would bring back that may have been deleted here before a tombstone was pruned: an item this device
 * lacks, dated (by the time the merge compares with deletions) before this device's `pruned` marker. Its tombstone
 * may be one that is gone, so the merge can't tell a deletion from an item never seen: a device or file that old
 * must be brought up to date first. Empty when nothing was pruned. Kanji progress and known words never count (their
 * tombstones are kept), nor the breakdown history (trimmed without tombstones) or what is never deleted (reviews, practice,
 * daily results, settings). Pure.
 */
export function resurrectionRisk(local: BackupSnapshot, merged: BackupSnapshot): string[] {
  const floor = prunedBefore(local);
  if (!floor) return [];
  const found: string[] = [];
  const check = <T>(name: string, mine: readonly T[], theirs: readonly T[], key: (item: T) => string, at: (item: T) => string) => {
    const here = new Set(mine.map(key));
    for (const item of theirs) if (!here.has(key(item)) && at(item) < floor) found.push(`${name} ${key(item)}`);
  };
  const listKey = (l: BackupSnapshot['customLists'][number]) => l.name.toLowerCase();
  check('list', local.customLists, merged.customLists, listKey, (l) => l.namedAt ?? l.createdAt);
  const localLists = new Map(local.customLists.map((l) => [listKey(l), l]));
  for (const list of merged.customLists) {
    const mine = localLists.get(listKey(list));
    if (!mine) continue;
    const items = (l: typeof list) => [
      ...l.kanji.map((k, i) => ({ id: `kanji ${k}`, at: l.kanjiAddedAt[i] ?? l.createdAt })),
      ...l.words.map((w, i) => ({ id: `word ${w}`, at: l.wordsAddedAt[i] ?? l.createdAt })),
    ];
    check(`list item ${list.name}:`, items(mine), items(list), (i) => i.id, (i) => i.at);
  }
  check('kanji note', local.kanjiNotes, merged.kanjiNotes, (n) => n.literal, (n) => n.updatedAt);
  check('word note', local.wordNotes, merged.wordNotes, (n) => String(n.wordId), (n) => n.updatedAt);
  check('sentence', local.customSentences, merged.customSentences, (s) => tombstoneKey(s.literal, s.createdAt), (s) => s.updatedAt);
  check('my word', local.myWords, merged.myWords, (w) => String(w.wordId), (w) => w.addedAt);
  check('card', local.srsCards, merged.srsCards, (c) => `${c.kind}:${c.literal ?? c.wordId}`, (c) => c.createdAt);
  check('saved line', local.minedSentences, merged.minedSentences, (l) => l.key, (l) => l.updatedAt);
  check('lesson note', local.lessonNotes, merged.lessonNotes, (n) => tombstoneKey(n.preset, n.lesson, n.key), (n) => n.updatedAt);
  return found;
}

/** The refusal `resurrectionRisk` leads to (services/db/syncApply.ts). */
export class StaleDataError extends Error {
  constructor(floor: string) {
    super(
      `Not merged: it has things from before ${floor.slice(0, 10)} that may have been deleted here (deletions are kept for a year). ` +
        'Restore a recent backup from this device there first.',
    );
    this.name = 'StaleDataError';
  }
}
