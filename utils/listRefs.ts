import type {
  ListRef,
  PracticeSource,
  PracticeSourceSetting,
  PriorityListIds,
  PriorityLists,
  WritingSource,
  WritingSourceSetting,
} from '@/types/review';

/**
 * Settings point at lists by name (`ListRef`): list ids differ between devices and change on every restore or sync
 * (backup.ts re-inserts the lists), names are what sync matches, in any case. These resolve a setting to this
 * device's ids when it is used, and turn a picked id back into a name to store.
 */

/** A list as these helpers need it (a `CustomList`, or a row of `custom_lists`). */
export interface NamedList {
  id: number;
  name: string;
}

/** How list names are compared: in any case, with JavaScript's (Unicode) lower case, as sync compares them. */
export const listNameKey = (name: string): string => name.toLowerCase();

/** The list a ref names: by name in any case; an old id-shaped ref by id while that list is still there. */
export function findListByRef<T extends NamedList>(lists: readonly T[], ref: ListRef | null | undefined): T | null {
  if (typeof ref === 'number') return lists.find((list) => list.id === ref) ?? null;
  if (typeof ref !== 'string') return null;
  const key = listNameKey(ref);
  return lists.find((list) => listNameKey(list.name) === key) ?? null;
}

/** The ref to store for a picked list id: its name (the id itself if the list is not known, which reads as gone later). */
export function listRefFor(lists: readonly NamedList[], listId: number): ListRef {
  return lists.find((list) => list.id === listId)?.name ?? listId;
}

/**
 * A writing source as it can be used now: a list resolved to its id on this device; a list that is gone (deleted,
 * renamed elsewhere, an old id no longer here) gives all kanji. Takes the stored form or a route's (`list:ID`), so
 * Today, the Review tab, the session and the widget all count from the same source.
 */
export function usableWritingSource(source: WritingSourceSetting | WritingSource, lists: readonly NamedList[]): WritingSource {
  if (source.kind !== 'list') return source;
  const list = findListByRef(lists, 'listId' in source ? source.listId : source.list);
  return list ? { kind: 'list', listId: list.id } : { kind: 'all' };
}

/** The stored form of a picked writing source: a list by its name. */
export function writingSourceSettingFor(source: WritingSource, lists: readonly NamedList[]): WritingSourceSetting {
  return source.kind === 'list' ? { kind: 'list', list: listRefFor(lists, source.listId) } : source;
}

/** The lists' ids on this device, each once and in order; refs to lists that are gone are dropped. */
export function listIdsForRefs(lists: readonly NamedList[], refs: readonly ListRef[]): number[] {
  const ids = refs.map((ref) => findListByRef(lists, ref)?.id).filter((id): id is number => id !== undefined);
  return [...new Set(ids)];
}

/** The stored form of a practice source: its lists by name (an id of no list here is left out). */
export function practiceSourceSettingFor(source: PracticeSource, lists: readonly NamedList[]): PracticeSourceSetting {
  if (source.kind !== 'lists') return source;
  const names = source.listIds.map((id) => lists.find((list) => list.id === id)?.name);
  return { kind: 'lists', lists: names.filter((name): name is string => name !== undefined) };
}

/**
 * The priority lists ("Lists first") after a tap on the list `name` (`names`: every list, in order): every list on is
 * `'all'`, so a list made later is on too. Names match in any case, as sync matches them.
 */
export function togglePriorityList(current: PriorityLists, name: string, names: readonly string[]): PriorityLists {
  const on = current === 'all' ? [...names] : names.filter((n) => current.some((c) => c.toLowerCase() === n.toLowerCase()));
  const next = on.includes(name) ? on.filter((n) => n !== name) : [...on, name];
  return names.every((n) => next.includes(n)) ? 'all' : names.filter((n) => next.includes(n));
}

/** Whether the list `name` is among the priority lists. */
export const isPriorityList = (current: PriorityLists, name: string): boolean =>
  current === 'all' || current.some((c) => c.toLowerCase() === name.toLowerCase());

/** The priority lists as this device's ids: every list, or the named ones found here (in any case). */
export function priorityListIdsFor(priority: PriorityLists, lists: readonly NamedList[]): PriorityListIds {
  return priority === 'all' ? 'all' : listIdsForRefs(lists, priority);
}

/** A ref after the list `from` was renamed `to`: a name ref of it takes the new name, anything else stays. */
export function renamedRef(ref: ListRef, from: string, to: string): ListRef {
  return typeof ref === 'string' && listNameKey(ref) === listNameKey(from) ? to : ref;
}

/** An old id-shaped ref as the name of its list here (a backup or sync then carries names); anything else stays. */
export function namedRef(ref: ListRef, lists: readonly NamedList[]): ListRef {
  return typeof ref === 'number' ? (lists.find((list) => list.id === ref)?.name ?? ref) : ref;
}

type Json = Record<string, unknown>;
const isJson = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const refOf = (...values: unknown[]): ListRef | null => {
  const value = values.find((v) => v !== undefined && v !== null);
  return typeof value === 'string' || typeof value === 'number' ? value : null;
};

/** A stored writing source with its list ref mapped (an old `listId` becomes `list`). */
function mapSourceRef(source: unknown, map: (ref: ListRef) => ListRef): unknown {
  if (!isJson(source) || source.kind !== 'list') return source;
  const ref = refOf(source.list, source.listId);
  if (ref === null) return source;
  const { listId: _old, ...rest } = source;
  return { ...rest, list: map(ref) };
}

/**
 * The settings areas (user.db `settings` by key, as a backup holds them) with every list they point at passed
 * through `map`: writing's source, the kanji of the day's, Practice's lists, the mixed review's lists, the lists first
 * (`flashcards.priorityLists`) and the lesson lists (`grammar.lessonLists`). Old id-shaped keys (`listId`, `listIds`,
 * `verbListId`…) are written as the name-shaped ones. Only the areas that changed are returned.
 */
export function mapSettingListRefs(settings: Readonly<Record<string, unknown>>, map: (ref: ListRef) => ListRef): Json {
  const next: Json = {};
  const area = (key: string, change: (value: Json) => Json) => {
    const value = settings[key];
    if (!isJson(value)) return;
    const changed = change(value);
    if (JSON.stringify(changed) !== JSON.stringify(value)) next[key] = changed;
  };
  area('writing', (v) => ({ ...v, source: mapSourceRef(v.source, map) }));
  area('ui', (v) => ({ ...v, kanjiOfTheDaySource: mapSourceRef(v.kanjiOfTheDaySource, map) }));
  area('drills', (v) => {
    const source = v.source;
    if (!isJson(source) || source.kind !== 'lists') return v;
    const refs = Array.isArray(source.lists) ? source.lists : Array.isArray(source.listIds) ? source.listIds : null;
    if (!refs) return v;
    const { listIds: _old, ...rest } = source;
    return { ...v, source: { ...rest, lists: refs.map((ref) => (isRef(ref) ? map(ref) : ref)) } };
  });
  area('mix', (v) => {
    const { listId, verbListId, adjectiveListId, ...rest } = v;
    const verb = refOf(v.verbList, verbListId, listId);
    const adjective = refOf(v.adjectiveList, adjectiveListId, listId);
    const out: Json = { ...rest };
    if (verb !== null || 'verbList' in v || verbListId !== undefined) out.verbList = verb === null ? null : map(verb);
    if (adjective !== null || 'adjectiveList' in v || adjectiveListId !== undefined) {
      out.adjectiveList = adjective === null ? null : map(adjective);
    }
    if (Array.isArray(v.extraLists)) {
      out.extraLists = v.extraLists.map((extra: unknown) => {
        if (!isJson(extra)) return extra;
        const ref = refOf(extra.list, extra.listId);
        const { listId: _old, ...others } = extra;
        return ref === null ? extra : { ...others, list: map(ref) };
      });
    }
    return out;
  });
  area('flashcards', (v) =>
    Array.isArray(v.priorityLists)
      ? { ...v, priorityLists: v.priorityLists.map((name: unknown) => (typeof name === 'string' ? map(name) : name)) }
      : v,
  );
  area('grammar', (v) =>
    isJson(v.lessonLists)
      ? {
          ...v,
          lessonLists: Object.fromEntries(
            Object.entries(v.lessonLists).map(([lesson, name]) => [lesson, typeof name === 'string' ? map(name) : name]),
          ),
        }
      : v,
  );
  return next;
}

const isRef = (value: unknown): value is ListRef => typeof value === 'string' || typeof value === 'number';
