import { describe, expect, it } from 'vitest';

import { keepExisting, listIdsOf, readChoice, savesToMyWords, whereSaved, withoutShowList, type SaveChoice } from '../saveChoice';

const lists = [
  { id: 12, name: 'Verbs' },
  { id: 15, name: 'Frieren · words' },
  { id: 20, name: 'MNN 5 · words' },
];

describe('the Save to… choice', () => {
  it('reads a choice kept by name against the lists there are now, dropping a list that is gone', () => {
    expect(readChoice({ myWords: true, showList: false, lists: ['verbs', 'Deleted', 'MNN 5 · words'], keepLine: true }, lists)).toEqual({
      myWords: true,
      showList: false,
      lists: ['Verbs', 'MNN 5 · words'],
      keepLine: true,
    });
  });

  it('reads an older choice with list ids: an id that still names a list becomes its name', () => {
    expect(readChoice({ myWords: false, showList: true, listIds: [20, 99] }, lists)).toEqual({ myWords: false, showList: true, lists: ['MNN 5 · words'] });
    expect(readChoice({ myWords: 'yes', listIds: [] }, lists)).toBeNull();
    expect(readChoice({ myWords: true }, lists)).toBeNull();
    expect(readChoice(null, lists)).toBeNull();
  });

  it('finds the lists’ ids by name at save, never one that is gone', () => {
    const choice: SaveChoice = { myWords: false, showList: false, lists: ['VERBS', 'Deleted', 'Verbs'] };
    expect(listIdsOf(choice, lists)).toEqual([12]);
    // After a sync the same list has a new id: the name still finds it.
    expect(listIdsOf(choice, [{ id: 31, name: 'Verbs' }])).toEqual([31]);
    expect(keepExisting(choice, lists).lists).toEqual(['Verbs']);
  });

  it('keeps the show’s own list out of the other lists', () => {
    expect(withoutShowList({ myWords: true, showList: true, lists: ['frieren · words', 'Verbs'] }, 'Frieren · words').lists).toEqual(['Verbs']);
    expect(withoutShowList({ myWords: true, showList: true, lists: ['Verbs'] }, null).lists).toEqual(['Verbs']);
  });

  it('saves to My words whenever a list is chosen, and the note names it', () => {
    const listOnly: SaveChoice = { myWords: false, showList: false, lists: ['Verbs'] };
    expect(savesToMyWords(listOnly, true)).toBe(true);
    expect(whereSaved(listOnly, null, lists)).toEqual(['My words', 'Verbs']);
    const showOnly: SaveChoice = { myWords: false, showList: true, lists: [] };
    expect(whereSaved(showOnly, 'Frieren · words', lists)).toEqual(['My words', 'Frieren · words']);
    // No show here: the show's list isn't a list, so nothing brings My words.
    expect(savesToMyWords(showOnly, false)).toBe(false);
    expect(whereSaved({ myWords: true, showList: false, lists: [] }, 'Frieren · words', lists)).toEqual(['My words']);
  });
});
