/**
 * Which list a copy under an old name is, for the sync merge (syncMerge.ts). Lists match by name, so a rename alone
 * looks like one list deleted and another made: the other device's items would be lost, or bring the old name back.
 * Each rename therefore leaves a record (`listRename`, queries.ts) saying what became of the name, and each deletion
 * a `listGone`, after which a list of the same name is another one. A backup without them merges by name, as before.
 * Pure.
 */
import { listNameKey } from '@/utils/listRefs';

import type { BackupSnapshot } from './backupFormat';
import { TOMBSTONE_KEY_SEPARATOR } from './tombstones';

interface Rename {
  from: string;
  to: string;
  createdAt: string;
  at: string;
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const byTime = (a: Rename, b: Rename) => compare(a.at, b.at) || compare(a.to, b.to) || compare(a.from, b.from);

export interface ListRenames {
  /** The name and time a copy called `name`, named at `namedAt`, has by now; null when no rename concerns it. */
  now(name: string, namedAt: string): { name: string; namedAt: string } | null;
  /** The newest name of a list once called `name` (for a setting that still says so); null if it was never renamed. */
  latest(name: string): string | null;
  /**
   * The names (lower case) the list now called `key` had before, each with the time from which the name is another
   * list's (item removals from then on are not this list's). `copies`: the lists being merged, as they are now.
   */
  earlier(key: string, copies: readonly { name: string; namedAt: string }[]): Map<string, string>;
}

export function listRenames(tombstones: BackupSnapshot['tombstones']): ListRenames {
  const renames: Rename[] = [];
  const gone = new Map<string, { at: string; createdAt: string }[]>();
  for (const t of tombstones) {
    const parts = t.key.split(TOMBSTONE_KEY_SEPARATOR);
    if (t.entity === 'listRename' && parts.length === 4) renames.push({ from: parts[0], to: parts[1], createdAt: parts[2], at: parts[3] });
    if (t.entity === 'listGone') {
      const key = listNameKey(parts[0]);
      gone.set(key, [...(gone.get(key) ?? []), { at: t.deletedAt, createdAt: parts[2] }]);
    }
  }
  renames.sort(byTime);
  const deletedBetween = (key: string, after: string, upTo: string) => (gone.get(key) ?? []).some((d) => d.at > after && d.at <= upTo);
  /** The renamed list itself deleted under its old name, by a device that hadn't heard of the rename. */
  const deletedSince = (r: Rename) => (gone.get(listNameKey(r.from)) ?? []).some((d) => d.at > r.at && d.createdAt === r.createdAt);

  // One list's renames: those made of the same list (on two devices), and each that carried on from another.
  const parent = renames.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  renames.forEach((a, i) => {
    renames.forEach((b, j) => {
      const sameList = a.createdAt === b.createdAt && listNameKey(a.from) === listNameKey(b.from);
      const next = listNameKey(a.to) === listNameKey(b.from) && a.at < b.at && !deletedBetween(listNameKey(a.to), a.at, b.at);
      if (i !== j && (sameList || next)) parent[root(i)] = root(j);
    });
  });
  // `renames` is sorted, so the last one seen of a list is its newest.
  const head = new Map<number, Rename>();
  renames.forEach((r, i) => head.set(root(i), r));

  return {
    now(name, namedAt) {
      const key = listNameKey(name);
      // What happened to the name after this copy got it, else the rename that gave it.
      let found = renames.findIndex(
        (r) => listNameKey(r.from) === key && r.at > namedAt && !deletedBetween(key, namedAt, r.at) && !deletedSince(r),
      );
      if (found < 0) found = renames.findIndex((r) => listNameKey(r.to) === key && r.at === namedAt);
      if (found < 0) return null;
      const last = head.get(root(found))!;
      return last.at > namedAt ? { name: last.to, namedAt: last.at } : null;
    },
    latest(name) {
      const key = listNameKey(name);
      for (let i = renames.length - 1; i >= 0; i -= 1) {
        if (listNameKey(renames[i].from) === key) return head.get(root(i))!.to;
      }
      return null;
    },
    earlier(key, copies) {
      const lists = new Set([...head].filter(([, r]) => listNameKey(r.to) === key).map(([id]) => id));
      const left = new Map<string, string>();
      renames.forEach((r, i) => {
        if (!lists.has(root(i))) return;
        for (const name of [r.from, r.to]) if (listNameKey(name) !== key) left.set(listNameKey(name), r.at);
      });
      const until = new Map<string, string>();
      for (const [name, at] of left) {
        const reused = [
          ...copies.filter((c) => listNameKey(c.name) === name).map((c) => c.namedAt),
          ...renames.filter((r, i) => !lists.has(root(i)) && listNameKey(r.to) === name).map((r) => r.at),
        ].filter((t) => t > at);
        until.set(name, reused.sort(compare)[0] ?? '\uffff');
      }
      return until;
    },
  };
}
