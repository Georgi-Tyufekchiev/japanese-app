import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { isFiltered, NO_FILTERS } from '../filters';
import { filterLists, moveHighlight, splitLists } from '../listStrip';
import { MoreLists } from '../MoreLists';

const lists = Array.from({ length: 34 }, (_, i) => ({ id: i + 1, name: `A list with a long name, number ${i + 1}`, createdAt: '', kanjiCount: 0, wordCount: i }));
const ids = (found: { id: number }[]) => found.map((l) => l.id);

describe('the row of lists on Words', () => {
  it('keeps the first few in their order and the rest behind More lists', () => {
    const { shown, more } = splitLists(lists, 'all');
    expect(ids(shown)).toEqual([1, 2, 3, 4]);
    expect(more).toHaveLength(30);
    expect(ids([...shown, ...more])).toEqual(ids(lists));
  });

  it('keeps the list filtered by on the row, once', () => {
    const { shown, more } = splitLists(lists, 20);
    expect(ids(shown)).toEqual([1, 2, 3, 4, 20]);
    expect(ids(more)).not.toContain(20);
    expect(ids(splitLists(lists, 2).shown)).toEqual([1, 2, 3, 4]);
  });

  it('needs no More lists for none or a few', () => {
    expect(splitLists([], 'all')).toEqual({ shown: [], more: [] });
    expect(splitLists(lists.slice(0, 5), 'mine').more).toEqual([]);
    expect(splitLists(lists.slice(0, 6), 'mine').more).toHaveLength(2);
  });

  it('finds by name and steps through what is found', () => {
    expect(ids(filterLists(lists, ' NUMBER 12'))).toEqual([12]);
    expect(filterLists(lists, 'zzz')).toEqual([]);
    expect([moveHighlight(0, false, 3), moveHighlight(1, true, 3), moveHighlight(2, true, 3)]).toEqual([0, 2, 2]);
  });

  it('is closed, with how many it holds, until asked', () => {
    const drop = () => ({ onDragOver: () => {}, onDragLeave: () => {}, onDrop: () => {} });
    const html = renderToStaticMarkup(createElement(MoreLists, { lists, dragType: 'x', dropTarget: null, onPick: () => {}, dropProps: drop }));
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('34');
    expect(html).not.toContain('role="listbox"');
  });
});

describe('an empty table', () => {
  it('offers to clear only when something narrows it', () => {
    const none = { scope: 'met' as const, ...NO_FILTERS };
    expect(isFiltered(none)).toBe(false);
    expect(isFiltered({ ...none, scope: 'dictionary' })).toBe(false);
    for (const narrowed of [{ text: 'a' }, { group: 'verb' as const }, { jlpt: 5 as const }, { state: 'known' as const }, { list: 'mine' as const }])
      expect(isFiltered({ ...none, ...narrowed })).toBe(true);
  });
});
