/**
 * The Words page's row of lists (docs/pc-reader.md 7.4): the first few stay on it, the others are behind "More lists".
 * The lists keep their own order; nothing is ranked.
 */
export const LISTS_ON_THE_ROW = 4;

/**
 * `shown`: the first `on` lists and the one filtered by; `more`: the rest. A single leftover stays on the row, as its
 * button would take the same room.
 */
export function splitLists<T extends { id: number }>(
  lists: readonly T[],
  active: number | 'mine' | 'all',
  on: number = LISTS_ON_THE_ROW,
): { shown: T[]; more: T[] } {
  if (lists.length <= on + 1) return { shown: [...lists], more: [] };
  const first = lists.slice(0, on);
  const rest = lists.slice(on);
  const chosen = rest.find((l) => l.id === active);
  return { shown: chosen ? [...first, chosen] : first, more: rest.filter((l) => l !== chosen) };
}

export const filterLists = <T extends { name: string }>(lists: readonly T[], text: string): T[] => {
  const wanted = text.trim().toLocaleLowerCase();
  return lists.filter((l) => l.name.toLocaleLowerCase().includes(wanted));
};

/** The highlighted option after ↑ or ↓ among `count`, stopping at the ends. */
export const moveHighlight = (at: number, down: boolean, count: number): number => Math.max(0, Math.min(count - 1, at + (down ? 1 : -1)));
