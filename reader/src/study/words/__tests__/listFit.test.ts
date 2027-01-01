import { describe, expect, it } from 'vitest';

import { byName } from '../../lists/order';
import { fitCount, matchingLists } from '../listFit';

describe('the list pills in one row', () => {
  it('shows all when they fit, without keeping room for More lists', () => {
    expect(fitCount([50, 50], 108, 8, 90)).toBe(2);
    expect(fitCount([], 0, 8, 90)).toBe(0);
  });
  it('keeps room for More lists when they do not', () => {
    expect(fitCount([50, 50, 50], 150, 8, 60)).toBe(1);
    expect(fitCount([50, 50], 40, 8, 60)).toBe(0);
  });
  it('filters by name and orders as a person counts', () => {
    const lists = [{ name: 'Lesson 10' }, { name: 'Food' }, { name: 'Lesson 2' }];
    expect(byName(lists).map((l) => l.name)).toEqual(['Food', 'Lesson 2', 'Lesson 10']);
    expect(matchingLists(lists, ' lesson ')).toHaveLength(2);
  });
});
