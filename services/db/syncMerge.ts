import type { DailyResult } from '@/types/daily';

import { BREAKDOWN_HISTORY_LIMIT, type BackupSnapshot } from './backupFormat';
import { tombstoneKey } from './tombstones';

/**
 * Merging two devices' data (phone and iPad) for sync: both send their snapshot (the backup format), each
 * merges, and both end up with the same data. Pure, and the same whichever side merges, so the devices
 * converge:
 *
 * - reviews only ever get added: the two logs are combined (FSRS memories are then replayed from the
 *   merged log on the device, services/sync.ts); practice answers too (they move no memory);
 * - everything else is the newer of the two, by its timestamp;
 * - deletions are remembered (tombstones): something stays deleted unless it was added again later.
 *
 * Ties are broken by content, so the result doesn't depend on which device merges.
 */

/**
 * Settings that belong to the device, not the learner: a voice installed on one may be missing on the
 * other, and each device has its own sync settings.
 */
export const DEVICE_LOCAL_SETTINGS: readonly string[] = ['speech', 'sync'];

type Snapshot = BackupSnapshot;

/** The later of two items by timestamp; equal timestamps compare by content, so either side picks the same. */
function newer<T>(a: T, b: T, time: (item: T) => string): T {
  const ta = time(a);
  const tb = time(b);
  if (ta !== tb) return ta > tb ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

/** Merges two keyed collections, keeping the newer of each pair. */
function mergeBy<T>(a: readonly T[], b: readonly T[], key: (item: T) => string, time: (item: T) => string): T[] {
  const byKey = new Map<string, T>();
  for (const item of [...a, ...b]) {
    const k = key(item);
    const seen = byKey.get(k);
    byKey.set(k, seen === undefined ? item : newer(seen, item, time));
  }
  return [...byKey.entries()].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)).map(([, item]) => item);
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const min = (a: string, b: string) => (a < b ? a : b);
const max = (a: string, b: string) => (a > b ? a : b);

/** The earliest `time` of each key over `items`, in one pass (a scan per key made a year's merge take seconds). */
function earliestBy<T>(items: readonly T[], key: (item: T) => string, time: (item: T) => string): Map<string, string> {
  const earliest = new Map<string, string>();
  for (const item of items) {
    const k = key(item);
    const seen = earliest.get(k);
    earliest.set(k, seen === undefined ? time(item) : min(seen, time(item)));
  }
  return earliest;
}

/**
 * Daily game results (docs/daily-games.md 7), one per game, day and level, never deleted. A finished result wins over
 * an unfinished one; between two finished ones the earlier `finishedAt` (the first try counts); between two unfinished
 * ones the newer `updatedAt`; any tie goes to the smaller `result`, and beyond that to the smaller JSON, so the choice
 * never depends on which device merges.
 */
function preferredDaily(a: DailyResult, b: DailyResult): DailyResult {
  const aDone = a.finishedAt !== null;
  const bDone = b.finishedAt !== null;
  if (aDone !== bDone) return aDone ? a : b;
  const byTime = aDone ? compare(a.finishedAt!, b.finishedAt!) : compare(b.updatedAt, a.updatedAt);
  if (byTime !== 0) return byTime < 0 ? a : b;
  const byResult = compare(a.result, b.result);
  if (byResult !== 0) return byResult < 0 ? a : b;
  return compare(JSON.stringify(a), JSON.stringify(b)) <= 0 ? a : b;
}

function mergeDailyResults(a: readonly DailyResult[], b: readonly DailyResult[]): DailyResult[] {
  const key = (r: DailyResult) => `${r.day}|${r.game}|${r.level}`;
  const byKey = new Map<string, DailyResult>();
  for (const r of [...a, ...b]) {
    const seen = byKey.get(key(r));
    byKey.set(key(r), seen === undefined ? r : preferredDaily(seen, r));
  }
  return [...byKey.entries()].sort(([x], [y]) => compare(x, y)).map(([, r]) => r);
}

/** A review's identity in the merge: two devices' copies of one review are one. */
export const reviewKey = (r: Snapshot['reviewLog'][number]): string => [r.mode, r.literal ?? '', r.wordId ?? '', r.reviewedAt].join('|');
/** A card's identity: its kind and kanji or word. */
export const cardKey = (c: Snapshot['srsCards'][number]): string => (c.kind === 'kanji' ? `kanji:${c.literal}` : `${c.kind}:${c.wordId}`);
/** A practice event's identity includes pattern and outcome, preserving opposite answers at one timestamp. */
export const practiceKey = (p: Snapshot['practiceLog'][number]): string =>
  [p.format, p.literal ?? '', p.wordId ?? '', p.answeredAt, ...(p.patternId === undefined ? [] : [p.patternId]), p.correct ? '1' : '0'].join('|');

/** `items` sorted by `keys` (compared in turn), computed once per item; stable. */
function sortedBy<T>(items: readonly T[], keys: (item: T) => readonly string[]): T[] {
  const keyed = items.map((item) => ({ item, keys: keys(item) }));
  keyed.sort((a, b) => {
    for (let i = 0; i < a.keys.length; i += 1) {
      const order = compare(a.keys[i], b.keys[i]);
      if (order !== 0) return order;
    }
    return 0;
  });
  return keyed.map(({ item }) => item);
}

/**
 * A snapshot read from a device with its rows in the order the merge gives them, not the order of their row ids
 * (`createUserDataSnapshot`): a sync stores only what changed and keeps the ids of the rows it keeps
 * (services/db/syncDiff.ts), so the same data must give the same snapshot whatever the ids. Content is unchanged; lists
 * keep their order (by id, which a sync and a restore keep the same).
 */
export function inMergeOrder(snapshot: Snapshot): Snapshot {
  const itemsInOrder = <T extends string | number>(items: readonly T[], addedAt: readonly string[], createdAt: string) => {
    const pairs = items.map((item, i) => [item, addedAt[i] ?? createdAt] as const);
    const sorted = sortedBy(pairs, ([item, at]) => [at, String(item)]);
    return { items: sorted.map(([item]) => item), addedAt: sorted.map(([, at]) => at) };
  };
  return {
    ...snapshot,
    srsCards: sortedBy(snapshot.srsCards, (c) => [cardKey(c)]),
    reviewLog: sortedBy(snapshot.reviewLog, (r) => [r.reviewedAt, reviewKey(r)]),
    customSentences: sortedBy(snapshot.customSentences, (s) => [tombstoneKey(s.literal, s.createdAt)]),
    customLists: snapshot.customLists.map((list) => {
      // A list item's time is never missing in a device's snapshot (only an old file lacks them).
      const kanji = itemsInOrder(list.kanji, list.kanjiAddedAt, list.createdAt);
      const words = itemsInOrder(list.words, list.wordsAddedAt, list.createdAt);
      return { ...list, kanji: kanji.items, kanjiAddedAt: kanji.addedAt, words: words.items, wordsAddedAt: words.addedAt };
    }),
    breakdownHistory: [...snapshot.breakdownHistory].sort((x, y) => compare(y.viewedAt, x.viewedAt) || compare(x.text, y.text)),
    practiceLog: sortedBy(snapshot.practiceLog, (p) => [p.answeredAt, practiceKey(p)]),
  };
}

export function mergeSnapshots(local: Snapshot, remote: Snapshot): Snapshot {
  const tombstones = mergeBy(
    [...local.tombstones, ...remote.tombstones],
    [],
    (t) => tombstoneKey(t.entity, t.key),
    (t) => t.deletedAt,
  );
  const deletedAt = new Map(tombstones.map((t) => [tombstoneKey(t.entity, t.key), t.deletedAt]));
  /** Still there: added (or changed) after any deletion of it; at the same moment, adding again wins. */
  const alive = (entity: string, key: string, at: string) => {
    const deleted = deletedAt.get(tombstoneKey(entity, key));
    return deleted === undefined || at >= deleted;
  };

  // Reviews: the union, oldest first.
  const reviewLog = mergeBy(
    local.reviewLog,
    remote.reviewLog,
    reviewKey,
    (r) => r.reviewedAt,
  ).sort((x, y) => (x.reviewedAt < y.reviewedAt ? -1 : x.reviewedAt > y.reviewedAt ? 1 : 0));

  // Kanji progress: the newer row (a review or a box change), with the memory last given by hand on either
  // device (where the replay after the merge starts).
  const manualMemory = new Map<string, Snapshot['leitner'][number]['manualMemory']>();
  for (const r of [...local.leitner, ...remote.leitner]) {
    const seen = manualMemory.get(r.literal);
    if (!r.manualMemory) continue;
    manualMemory.set(r.literal, seen ? newer(seen, r.manualMemory, (m) => m.lastReview) : r.manualMemory);
  }
  const leitner = mergeBy(local.leitner, remote.leitner, (r) => r.literal, (r) => r.updatedAt)
    .filter((r) => alive('writing', r.literal, r.updatedAt))
    .map((r) => ({ ...r, manualMemory: manualMemory.get(r.literal) ?? null }));

  // Cards: the one reviewed last, from its earliest first review (since any deletion).
  const cardRows = [...local.srsCards, ...remote.srsCards].filter((c) => alive('card', cardKey(c), c.createdAt));
  const cardCreatedAt = earliestBy(cardRows, cardKey, (c) => c.createdAt);
  const srsCards = mergeBy(cardRows, [], cardKey, (c) => c.lastReviewedAt ?? c.createdAt).map((card) => ({
    ...card,
    createdAt: cardCreatedAt.get(cardKey(card)) ?? card.createdAt,
  }));

  const customSentences = mergeBy(
    local.customSentences,
    remote.customSentences,
    (s) => tombstoneKey(s.literal, s.createdAt),
    (s) => s.updatedAt,
  ).filter((s) => alive('sentence', tombstoneKey(s.literal, s.createdAt), s.updatedAt));

  // Lists by name (any case); each item kept if added after any removal of it, in the order added.
  const listKey = (name: string) => name.toLowerCase();
  const listDeletedAt = new Map<string, string>();
  for (const t of tombstones.filter((t) => t.entity === 'list')) {
    listDeletedAt.set(listKey(t.key), max(listDeletedAt.get(listKey(t.key)) ?? '', t.deletedAt));
  }
  const listGroups = new Map<string, Snapshot['customLists']>();
  for (const list of [...local.customLists, ...remote.customLists]) {
    listGroups.set(listKey(list.name), [...(listGroups.get(listKey(list.name)) ?? []), list]);
  }
  /** When a copy got its name (a snapshot from before `namedAt`: when it was made). */
  const namedAt = (l: Snapshot['customLists'][number]) => l.namedAt ?? l.createdAt;
  const customLists = [...listGroups.entries()]
    .sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))
    .flatMap(([key, lists]) => {
      // The name given last (a rename that only changed case included); a tie goes to the first name in order.
      const named = lists.reduce((a, b) => {
        const byTime = compare(namedAt(a), namedAt(b));
        return byTime > 0 || (byTime === 0 && compare(a.name, b.name) <= 0) ? a : b;
      });
      const createdAt = lists.reduce((at, l) => min(at, l.createdAt), lists[0].createdAt);
      // A deletion of the name (or a rename away from it) ends the copies named before it: such a copy keeps only what
      // was added to it since. A copy named at or after it (made again, or renamed to it) is another list and keeps all.
      const deleted = listDeletedAt.get(key);
      const current = (l: (typeof lists)[number]) => deleted === undefined || namedAt(l) >= deleted;
      const items = <T extends string | number>(pick: (l: (typeof lists)[number]) => [T, string][], entity: string) => {
        const added = new Map<T, string>();
        for (const l of lists) {
          for (const [item, at] of pick(l)) {
            if (current(l) || at >= deleted!) added.set(item, max(added.get(item) ?? '', at));
          }
        }
        return [...added.entries()]
          .filter(([item, at]) => lists.some((l) => alive(entity, tombstoneKey(l.name, item), at)))
          .sort(([x, ax], [y, ay]) => (ax !== ay ? (ax < ay ? -1 : 1) : String(x) < String(y) ? -1 : 1));
      };
      const kanji = items((l) => l.kanji.map((k, i) => [k, l.kanjiAddedAt[i] ?? l.createdAt]), 'listKanji');
      const words = items((l) => l.words.map((w, i) => [w, l.wordsAddedAt[i] ?? l.createdAt]), 'listWord');
      // Deleted (or renamed away) after every copy got its name, and nothing added to it since: gone.
      const addedSince = (l: (typeof lists)[number]) =>
        [...l.kanjiAddedAt, ...l.wordsAddedAt].some((at) => at >= deleted!);
      if (!lists.some(current) && !lists.some(addedSince)) return [];
      return [
        {
          name: named.name,
          createdAt,
          namedAt: namedAt(named),
          kanji: kanji.map(([k]) => k),
          kanjiAddedAt: kanji.map(([, at]) => at),
          words: words.map(([w]) => w),
          wordsAddedAt: words.map(([, at]) => at),
        },
      ];
    });

  const kanjiNotes = mergeBy(local.kanjiNotes, remote.kanjiNotes, (n) => n.literal, (n) => n.updatedAt).filter((n) =>
    alive('kanjiNote', n.literal, n.updatedAt),
  );
  const wordNotes = mergeBy(local.wordNotes, remote.wordNotes, (n) => String(n.wordId), (n) => n.updatedAt).filter(
    (n) => alive('wordNote', String(n.wordId), n.updatedAt),
  );

  const historyCreatedAt = earliestBy(
    [...local.breakdownHistory, ...remote.breakdownHistory],
    (h) => h.text,
    (h) => h.createdAt,
  );
  const breakdownHistory = mergeBy(local.breakdownHistory, remote.breakdownHistory, (h) => h.text, (h) => h.viewedAt)
    .map((h) => ({ ...h, createdAt: historyCreatedAt.get(h.text) ?? h.createdAt }))
    .filter((h) => alive('history', h.text, h.viewedAt))
    // Newest first, and only as many as a device keeps (it trims without tombstones, so the union would only grow).
    .sort((x, y) => compare(y.viewedAt, x.viewedAt) || compare(x.text, y.text))
    .slice(0, BREAKDOWN_HISTORY_LIMIT);

  // My words: in it if added after any removal; since the earliest such addition.
  const myWordRows = [...local.myWords, ...remote.myWords].filter((w) => alive('myWord', String(w.wordId), w.addedAt));
  const myWordAddedAt = earliestBy(myWordRows, (w) => String(w.wordId), (w) => w.addedAt);
  const myWords = mergeBy(myWordRows, [], (w) => String(w.wordId), (w) => w.addedAt)
    .map((w) => ({ ...w, addedAt: myWordAddedAt.get(String(w.wordId)) ?? w.addedAt }))
    .sort((x, y) => (x.addedAt < y.addedAt ? -1 : x.addedAt > y.addedAt ? 1 : x.wordId - y.wordId));

  const wordStates = mergeBy(local.wordStates, remote.wordStates, (s) => String(s.wordId), (s) => s.updatedAt).filter((s) =>
    alive('wordState', String(s.wordId), s.updatedAt),
  );

  const minedSentences = mergeBy(local.minedSentences, remote.minedSentences, (l) => l.key, (l) => l.updatedAt)
    .filter((l) => alive('savedLine', l.key, l.updatedAt))
    .sort((x, y) => (x.createdAt > y.createdAt ? -1 : x.createdAt < y.createdAt ? 1 : x.key < y.key ? -1 : 1));

  const dailyResults = mergeDailyResults(local.dailyResults, remote.dailyResults);

  // Lesson notes by preset, lesson and key: the newer of each, unless deleted after it.
  const noteKey = (n: Snapshot['lessonNotes'][number]) => tombstoneKey(n.preset, n.lesson, n.key);
  const lessonNotes = mergeBy(local.lessonNotes, remote.lessonNotes, noteKey, (n) => n.updatedAt).filter((n) =>
    alive('lessonNote', noteKey(n), n.updatedAt),
  );

  // Practice answers (docs/practice.md 5): the union, like reviews; never deleted (no tombstones), oldest first.
  const practiceLog = mergeBy(local.practiceLog, remote.practiceLog, practiceKey, (p) => p.answeredAt).sort((x, y) =>
    x.answeredAt !== y.answeredAt ? compare(x.answeredAt, y.answeredAt) : compare(practiceKey(x), practiceKey(y)),
  );

  // Portable learner decisions: retain every unresolved head, including the selected head, so a later device can
  // flatten conflicts without depending on merge order. The selected head's revision is parentRevision while the
  // row revision is a deterministic merge node; a deliberate local save creates a child of that merge node.
  const decisions = new Map<string, NonNullable<BackupSnapshot['translationDecisions']>[number]>();
  const alternatives = (value: string | null): Record<string, unknown>[] => {
    if (!value) return [];
    try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed.filter(x => x && typeof x === 'object' && typeof x.revision === 'string' && typeof x.kind === 'string' && (x.text === null || typeof x.text === 'string')) : []; }
    catch { return []; }
  };
  type Head = { key: string; revision: string; parentRevision: string | null; kind: 'manual' | 'accepted' | 'reset'; text: string | null; basis: string; dismissed: string | null };
  const headOf = (item: NonNullable<BackupSnapshot['translationDecisions']>[number]): Head => ({
    key: item.key, revision: item.conflict ? item.parentRevision ?? item.revision : item.revision,
    parentRevision: item.conflict ? null : item.parentRevision, kind: item.kind, text: item.text, basis: item.basis, dismissed: item.dismissed,
  });
  const headsOf = (item: NonNullable<BackupSnapshot['translationDecisions']>[number]): Head[] => {
    if (!item.conflict) return [headOf(item)];
    const rows = alternatives(item.alternative).filter((x) => x.key === item.key && (x.kind === 'manual' || x.kind === 'accepted' || x.kind === 'reset') && typeof x.basis === 'string');
    const all = [headOf(item), ...rows as Head[]];
    return [...new Map(all.map((head) => [head.revision, head])).values()];
  };
  const digest = (value: string) => {
    let a = 0x811c9dc5;
    let b = 0x9e3779b9;
    for (let i = 0; i < value.length; i += 1) { a = Math.imul(a ^ value.charCodeAt(i), 0x01000193); b = Math.imul(b ^ value.charCodeAt(i), 0x85ebca6b); }
    return `merge-${(a >>> 0).toString(16)}${(b >>> 0).toString(16)}`;
  };
  const isAncestor = (ancestor: string, revision: string) => {
    const token = ancestor.split('>').pop();
    return !!token && revision.split('>').slice(0, -1).includes(token);
  };
  const mergeDecision = (left: NonNullable<BackupSnapshot['translationDecisions']>[number], right: NonNullable<BackupSnapshot['translationDecisions']>[number]) => {
    const all = new Map<string, Head>();
    for (const head of [...headsOf(left), ...headsOf(right)]) all.set(head.revision, head);
    const candidates = [...all.values()];
    if (!candidates.length) return left;
    const rank = (kind: string) => kind === 'manual' || kind === 'reset' ? 3 : 2;
    const winner = candidates.slice().sort((a, b) => rank(b.kind) - rank(a.kind) || b.revision.localeCompare(a.revision))[0];
    if (candidates.length === 1) return { ...left, ...winner, revision: winner.revision, parentRevision: winner.parentRevision, conflict: false, alternative: null };
    const heads = candidates.sort((a, b) => a.revision.localeCompare(b.revision));
    const revTokens = [...new Set(heads.flatMap((h) => h.revision.split('>').filter((part) => part && part !== 'root')))].sort();
    const revision = ['root', ...revTokens, digest(heads.map((h) => h.revision).join('\n'))].join('>');
    const alternative = JSON.stringify(heads);
    return { ...left, ...winner, revision, parentRevision: winner.revision, conflict: true, alternative };
  };
  for (const item of [...(local.translationDecisions ?? []), ...(remote.translationDecisions ?? [])]) {
    const seen = decisions.get(item.key);
    if (!seen) { decisions.set(item.key, item); continue; }
    if (seen.revision === item.revision && !seen.conflict && !item.conflict) continue;
    if (!seen.conflict && (seen.parentRevision === item.revision || isAncestor(item.revision, seen.revision))) continue;
    if (!item.conflict && (item.parentRevision === seen.revision || isAncestor(seen.revision, item.revision))) { decisions.set(item.key, item); continue; }
    decisions.set(item.key, mergeDecision(seen, item));
  }

  // Settings area by area: the newer, except those that belong to this device.
  const settings: Record<string, unknown> = {};
  const settingsUpdatedAt: Record<string, string> = {};
  for (const key of [...new Set([...Object.keys(local.settings), ...Object.keys(remote.settings)])].sort()) {
    const mine = { value: local.settings[key], at: local.settingsUpdatedAt[key] ?? '' };
    const theirs = { value: remote.settings[key], at: remote.settingsUpdatedAt[key] ?? '' };
    const pick = DEVICE_LOCAL_SETTINGS.includes(key)
      ? mine
      : mine.value === undefined
        ? theirs
        : theirs.value === undefined
          ? mine
          : newer(mine, theirs, (s) => s.at);
    if (pick.value === undefined) continue;
    settings[key] = pick.value;
    if (pick.at) settingsUpdatedAt[key] = pick.at;
  }

  return {
    format: local.format,
    version: local.version,
    exportedAt: max(local.exportedAt, remote.exportedAt),
    leitner,
    srsCards,
    reviewLog,
    customSentences,
    customLists,
    kanjiNotes,
    wordNotes,
    breakdownHistory,
    myWords,
    wordStates,
    minedSentences,
    dailyResults,
    lessonNotes,
    practiceLog,
    ...(local.translationDecisions === undefined && remote.translationDecisions === undefined ? {} : {
      translationDecisions: [...decisions.values()].sort((a, b) => a.key.localeCompare(b.key)),
    }),
    settings,
    settingsUpdatedAt,
    tombstones,
  };
}
