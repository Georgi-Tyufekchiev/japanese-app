import type { MinedIndex, MinedSource } from './sources';

/** What is chosen when the chosen line goes: the one under it in the list, else the one over it. */
export function neighbourAfterDelete(keys: readonly string[], deleted: string): string | null {
  const at = keys.indexOf(deleted);
  if (at < 0) return null;
  return keys[at + 1] ?? keys[at - 1] ?? null;
}

/** Every source, the one with the newest line first. */
export function sourcesByNewest(index: MinedIndex): MinedSource[] {
  return index.groups.flatMap((g) => g.sources).sort((a, b) => b.newest.localeCompare(a.newest) || a.title.localeCompare(b.title));
}

/** The sources shown in the filter row: the newest few, the chosen one always among them. */
export function recentSources(index: MinedIndex, choice: string, most: number): MinedSource[] {
  const sources = sourcesByNewest(index);
  const recent = sources.slice(0, most);
  const chosen = sources.find((s) => s.id === choice);
  return chosen && !recent.includes(chosen) ? [...recent.slice(0, most - 1), chosen] : recent;
}

/** The groups narrowed to sources whose title or kind holds the query. */
export function filterGroups(index: MinedIndex, query: string): MinedIndex['groups'] {
  const q = query.trim().toLowerCase();
  if (!q) return index.groups;
  return index.groups.flatMap((g) => {
    const sources = g.label.toLowerCase().includes(q) ? g.sources : g.sources.filter((s) => s.title.toLowerCase().includes(q));
    return sources.length > 0 ? [{ ...g, sources }] : [];
  });
}
