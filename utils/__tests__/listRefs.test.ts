import { writingSourceSetting } from '@/types/review';
import {
  findListByRef,
  isPriorityList,
  mapSettingListRefs,
  namedRef,
  renamedRef,
  togglePriorityList,
  usableWritingSource,
  writingSourceSettingFor,
} from '@/utils/listRefs';

const lists = [
  { id: 4, name: 'Ärger' },
  { id: 9, name: 'Verbs' },
];

describe('list refs', () => {
  it('toggles a list in "Lists first": every list on is all, none on is none', () => {
    const names = ['Ärger', 'Verbs', 'MNN 3'];
    expect(togglePriorityList('all', 'Verbs', names)).toEqual(['Ärger', 'MNN 3']);
    expect(togglePriorityList(['ärger', 'MNN 3'], 'Verbs', names)).toBe('all');
    expect(togglePriorityList(['Verbs'], 'Verbs', names)).toEqual([]);
    expect(togglePriorityList([], 'MNN 3', names)).toEqual(['MNN 3']);
    expect(isPriorityList('all', 'Verbs')).toBe(true);
    expect(isPriorityList(['VERBS'], 'Verbs')).toBe(true);
    expect(isPriorityList([], 'Verbs')).toBe(false);
  });

  it('finds a list by name in any case (Unicode, as sync matches names) or by an old id', () => {
    expect(findListByRef(lists, 'ärger')?.id).toBe(4);
    expect(findListByRef(lists, 'VERBS')?.id).toBe(9);
    expect(findListByRef(lists, 9)?.name).toBe('Verbs');
    expect(findListByRef(lists, 'Other')).toBeNull();
    expect(findListByRef(lists, 5)).toBeNull();
  });

  it('resolves a stored or routed writing source, a gone list reading as all kanji', () => {
    expect(usableWritingSource({ kind: 'list', list: 'ÄRGER' }, lists)).toEqual({ kind: 'list', listId: 4 });
    expect(usableWritingSource({ kind: 'list', listId: 9 }, lists)).toEqual({ kind: 'list', listId: 9 });
    expect(usableWritingSource({ kind: 'list', list: 'Gone' }, lists)).toEqual({ kind: 'all' });
    expect(usableWritingSource({ kind: 'list', listId: 3 }, lists)).toEqual({ kind: 'all' });
    expect(usableWritingSource({ kind: 'jlpt', level: 4 }, [])).toEqual({ kind: 'jlpt', level: 4 });
    expect(writingSourceSettingFor({ kind: 'list', listId: 9 }, lists)).toEqual({ kind: 'list', list: 'Verbs' });
  });

  it('reads the stored source in both shapes', () => {
    expect(writingSourceSetting({ kind: 'list', list: 'Verbs' })).toEqual({ kind: 'list', list: 'Verbs' });
    expect(writingSourceSetting({ kind: 'list', listId: 3 })).toEqual({ kind: 'list', list: 3 });
    expect(writingSourceSetting({ kind: 'list', list: '' })).toBeNull();
    expect(writingSourceSetting({ kind: 'jlpt', level: 2 })).toEqual({ kind: 'jlpt', level: 2 });
    expect(writingSourceSetting('all')).toBeNull();
  });

  it('names the old id-shaped settings and leaves the rest as they are', () => {
    const settings = {
      writing: { source: { kind: 'list', listId: 4 }, dailyNewLimit: 3 },
      ui: { kanjiOfTheDaySource: { kind: 'all' } },
      drills: { source: { kind: 'lists', listIds: [9, 7] }, count: 5 },
      mix: { kanji: 2, listId: 9, extraLists: [{ listId: 4, count: 1 }] },
      flashcards: { priorityLists: ['Verbs'] },
      speech: { rate: 1 },
    };
    expect(mapSettingListRefs(settings, (ref) => namedRef(ref, lists))).toEqual({
      writing: { source: { kind: 'list', list: 'Ärger' }, dailyNewLimit: 3 },
      drills: { source: { kind: 'lists', lists: ['Verbs', 7] }, count: 5 },
      mix: { kanji: 2, verbList: 'Verbs', adjectiveList: 'Verbs', extraLists: [{ list: 'Ärger', count: 1 }] },
    });
  });

  it('renames a name ref in any case, never an id', () => {
    expect(renamedRef('verbs', 'Verbs', 'Doing words')).toBe('Doing words');
    expect(renamedRef('Other', 'Verbs', 'Doing words')).toBe('Other');
    expect(renamedRef(9, 'Verbs', 'Doing words')).toBe(9);
    const settings = { grammar: { lesson: 3, lessonLists: { 3: 'VERBS', 4: 'Other' } }, flashcards: { priorityLists: 'all' } };
    expect(mapSettingListRefs(settings, (ref) => renamedRef(ref, 'Verbs', 'Doing words'))).toEqual({
      grammar: { lesson: 3, lessonLists: { 3: 'Doing words', 4: 'Other' } },
    });
  });
});
