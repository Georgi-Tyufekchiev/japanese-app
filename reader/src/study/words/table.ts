import type { Word, WordKnowledge } from '@/types/kanji';

/**
 * The Words table's rules (docs/pc-reader.md 4.9), apart from the screen so they can be tested: sorting by a column
 * and selecting rows with the mouse as in a file manager (click, Ctrl-click, Shift-click).
 */

export type SortColumn = 'order' | 'state' | 'word' | 'reading' | 'meaning' | 'jlpt' | 'usage';

export interface Sort {
  column: SortColumn;
  descending: boolean;
}

const STATE_RANK: Record<WordKnowledge, number> = { new: 0, learning: 1, known: 2 };
const japanese = new Intl.Collator('ja');
const english = new Intl.Collator('en', { sensitivity: 'base' });

/** How each column compares two words, ascending; ties keep the loaded (beginner) order. */
const COMPARE: Record<Exclude<SortColumn, 'order'>, (a: Word, b: Word) => number> = {
  state: (a, b) => STATE_RANK[a.knowledge ?? 'new'] - STATE_RANK[b.knowledge ?? 'new'],
  word: (a, b) => japanese.compare(a.word, b.word),
  reading: (a, b) => japanese.compare(a.reading, b.reading),
  meaning: (a, b) => english.compare(a.meaning, b.meaning),
  // N5 first; words on no list last.
  jlpt: (a, b) => (b.vocabJlpt ?? 0) - (a.vocabJlpt ?? 0),
  // Most used in the corpus first.
  usage: (a, b) => b.usage - a.usage,
};

export function sortWords(words: readonly Word[], sort: Sort): Word[] {
  if (sort.column === 'order') return sort.descending ? [...words].reverse() : [...words];
  const compare = COMPARE[sort.column];
  const order = new Map(words.map((w, i) => [w.id, i]));
  return [...words].sort((a, b) => {
    const c = compare(a, b);
    return (sort.descending ? -c : c) || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0);
  });
}

/** Clicking a column's header: sort by it, or turn the order around if it already sorts. */
export function nextSort(current: Sort, column: SortColumn): Sort {
  return current.column === column ? { column, descending: !current.descending } : { column, descending: false };
}

export interface Selection {
  ids: ReadonlySet<number>;
  /** The row a Shift-click extends from. */
  anchor: number | null;
}

export const NO_SELECTION: Selection = { ids: new Set(), anchor: null };

/**
 * A click on the row with `id` among `rows` (in their shown order): plain selects only it, Ctrl toggles it, Shift
 * selects the range from the anchor (added to the selection with Ctrl too).
 */
export function clickRow(
  selection: Selection,
  rows: readonly number[],
  id: number,
  { shift = false, ctrl = false }: { shift?: boolean; ctrl?: boolean } = {},
): Selection {
  if (shift && selection.anchor !== null && rows.includes(selection.anchor)) {
    const [from, to] = [rows.indexOf(selection.anchor), rows.indexOf(id)].sort((a, b) => a - b);
    const range = rows.slice(from, to + 1);
    return { ids: new Set([...(ctrl ? selection.ids : []), ...range]), anchor: selection.anchor };
  }
  if (ctrl) {
    const ids = new Set(selection.ids);
    if (ids.has(id)) ids.delete(id);
    else ids.add(id);
    return { ids, anchor: id };
  }
  return { ids: new Set([id]), anchor: id };
}

/** The words an action applies to: the selection, or the clicked row when it isn't part of it. */
export function actionTargets(selection: Selection, id: number): number[] {
  return selection.ids.has(id) ? [...selection.ids] : [id];
}
