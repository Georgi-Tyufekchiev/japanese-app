/**
 * The "Save to…" choice remembered per show (docs/pc-reader.md 4.7), as plain data: no storage, no database, so the
 * rules are tested on their own. Lists are remembered by name, never by id: a list's id changes when a sync or a
 * restore puts the lists back, and a list can be deleted (lists meet by name when data merges).
 */
export interface SaveChoice {
  /** My words as the learner ticked it; a list chosen brings the word there anyway (`savesToMyWords`). */
  myWords: boolean;
  /** The show's own list ("<show> · words"). */
  showList: boolean;
  /** Other lists, by name. */
  lists: string[];
  /** The line kept with the word (a saved line: on its page and flashcard in KanjiApp); one word at a time. */
  keepLine?: boolean;
}

/** A list as the picker knows it. */
export interface ListRef {
  id: number;
  name: string;
}

/** Two list names that are the same list (KanjiApp matches lists by name, ignoring case). */
export const sameName = (a: string, b: string): boolean => a.toLocaleLowerCase() === b.toLocaleLowerCase();

/** The list of that name (case-insensitive, as KanjiApp matches lists), or undefined when there is none. */
export const findList = <L extends ListRef>(lists: readonly L[], name: string): L | undefined => lists.find((l) => sameName(l.name, name));

/** Whether the choice holds a list of that name. */
export const choiceHasList = (choice: SaveChoice, name: string): boolean => choice.lists.some((n) => sameName(n, name));

/**
 * A stored choice read back against the lists there are now: names spelled as the list is now, lists that are gone
 * dropped. An older choice kept list ids; those that still name a list become its name. Null for anything else.
 */
export function readChoice(raw: unknown, lists: readonly ListRef[]): SaveChoice | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.myWords !== 'boolean') return null;
  const names = Array.isArray(r.lists)
    ? r.lists.filter((n): n is string => typeof n === 'string').map((n) => findList(lists, n)?.name)
    : Array.isArray(r.listIds)
      ? r.listIds.map((id) => lists.find((l) => l.id === id)?.name)
      : null;
  if (names === null) return null;
  const kept = [...new Set(names.filter((n): n is string => n !== undefined))];
  return {
    myWords: r.myWords,
    showList: r.showList === true,
    lists: kept,
    ...(typeof r.keepLine === 'boolean' ? { keepLine: r.keepLine } : {}),
  };
}

/** The choice with only the lists that exist now, each spelled as it is now. */
export const keepExisting = (choice: SaveChoice, lists: readonly ListRef[]): SaveChoice => ({
  ...choice,
  lists: [...new Set(choice.lists.flatMap((name) => findList(lists, name)?.name ?? []))],
});

/** The ids of the chosen lists that exist now (a list deleted meanwhile is left out). */
export const listIdsOf = (choice: SaveChoice, lists: readonly ListRef[]): number[] => [
  ...new Set(choice.lists.flatMap((name) => findList(lists, name)?.id ?? [])),
];

/** Whether any list is chosen: the show's own (when there is a show) or another. */
export const choosesList = (choice: SaveChoice, hasShowList: boolean): boolean => (choice.showList && hasShowList) || choice.lists.length > 0;

/** A word put in a list joins My words (KanjiApp's rule), so My words is on whenever a list is chosen. */
export const savesToMyWords = (choice: SaveChoice, hasShowList: boolean): boolean => choice.myWords || choosesList(choice, hasShowList);

/** The show's own list goes by `showList` alone, never among the other lists (the picker draws it once). */
export const withoutShowList = (choice: SaveChoice, showList: string | null): SaveChoice =>
  showList ? { ...choice, lists: choice.lists.filter((name) => !sameName(name, showList)) } : choice;

/** Where the words went, for the note: My words first, then the show's list, then the others that exist. */
export function whereSaved(choice: SaveChoice, showList: string | null, lists: readonly ListRef[]): string[] {
  return [
    ...(savesToMyWords(choice, showList !== null) ? ['My words'] : []),
    ...(choice.showList && showList ? [showList] : []),
    ...choice.lists.flatMap((name) => findList(lists, name)?.name ?? []),
  ];
}
