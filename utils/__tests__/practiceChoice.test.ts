import { practiceChoiceDetail, practiceSourceLabel } from '../practiceChoice';

const lists = [
  { id: 1, name: 'MNN 3 · words' },
  { id: 2, name: 'Verbs' },
];

describe('practiceChoiceDetail', () => {
  it('names the source and the count', () => {
    expect(practiceChoiceDetail({ source: { kind: 'started' }, count: 20 }, lists)).toBe('Started kanji · 20');
    expect(practiceChoiceDetail({ source: { kind: 'mine' }, count: 20 }, lists)).toBe('My words · 20');
  });

  it('names a single list and counts several', () => {
    expect(practiceSourceLabel({ kind: 'lists', listIds: [2] }, lists)).toBe('Verbs');
    expect(practiceChoiceDetail({ source: { kind: 'lists', listIds: [1, 2] }, count: 10 }, lists)).toBe('2 lists · 10');
  });

  it('falls back when the list is not known', () => {
    expect(practiceSourceLabel({ kind: 'lists', listIds: [9] }, lists)).toBe('1 list');
  });
});
