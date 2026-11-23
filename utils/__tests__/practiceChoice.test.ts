import { practiceChoiceDetail, practiceSourceLabel, practiceStartCount } from '../practiceChoice';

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

describe('practiceStartCount', () => {
  const ready = { flashcards: 8, produce: 0, reading: 30, compounds: 4 };

  it('is the count when the formats hold enough', () => {
    expect(practiceStartCount(20, ['flashcards', 'reading'], ready)).toBe(20);
  });

  it('is what the formats hold when that is less', () => {
    expect(practiceStartCount(20, ['flashcards', 'compounds'], ready)).toBe(12);
  });

  it('is 0 when nothing chosen is ready', () => {
    expect(practiceStartCount(20, ['produce'], ready)).toBe(0);
  });
});
