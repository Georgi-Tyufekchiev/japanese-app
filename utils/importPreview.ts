import { IMPORT_KINDS, type ImportKind } from './wordImport';

export interface PreviewItem {
  wordId: number;
  kind: ImportKind;
}

export interface ImportDestination {
  /** The list's name as it will be written. */
  name: string;
  /** Words this import adds to it. */
  added: number;
}

export interface ImportPlan<T extends PreviewItem> {
  /** One list, or one per kind, in the order `importWords` writes them. */
  destinations: ImportDestination[];
  /** Words that will be added to a list. */
  fresh: T[];
  /** Words their list holds already. */
  already: T[];
  /** Rows that name a word an earlier row named. */
  repeated: T[];
}

/**
 * What `importWords` will do with the matched rows, to show before it does it: each word once (its first row), into
 * `listName`, or into one list per kind when `split`; a word its list already holds is not added again.
 * `heldBy` gives the word ids of an existing list by its name in lower case.
 */
export function planImport<T extends PreviewItem>(
  items: readonly T[],
  options: { split: boolean; listName: string; kindName: (listName: string, kind: ImportKind) => string },
  heldBy: ReadonlyMap<string, ReadonlySet<number>>,
): ImportPlan<T> {
  const seen = new Set<number>();
  const unique: T[] = [];
  const repeated: T[] = [];
  for (const item of items) {
    if (seen.has(item.wordId)) repeated.push(item);
    else {
      seen.add(item.wordId);
      unique.push(item);
    }
  }
  const groups = options.split
    ? IMPORT_KINDS.map((kind) => ({ name: options.kindName(options.listName, kind), items: unique.filter((i) => i.kind === kind) }))
    : [{ name: options.listName.trim(), items: unique }];
  const already = new Set<T>();
  const destinations: ImportDestination[] = [];
  for (const group of groups.filter((g) => g.items.length > 0)) {
    const held = heldBy.get(group.name.toLowerCase());
    const old = held ? group.items.filter((i) => held.has(i.wordId)) : [];
    for (const item of old) already.add(item);
    destinations.push({ name: group.name, added: group.items.length - old.length });
  }
  return { destinations, fresh: unique.filter((i) => !already.has(i)), already: unique.filter((i) => already.has(i)), repeated };
}
