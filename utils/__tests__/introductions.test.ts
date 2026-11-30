import { sessionProgress, withIntroductions } from '@/utils/introductions';

const label = (steps: { item: string; intro: boolean }[]) => steps.map((s) => (s.intro ? `+${s.item}` : s.item)).join(' ');
const isNew = (item: string) => item === item.toUpperCase();

describe('withIntroductions', () => {
  it('leaves sessions without new items as they are', () => {
    expect(label(withIntroductions(['a', 'b', 'c'], isNew))).toBe('a b c');
  });

  it('tests a new item three steps after its introduction', () => {
    expect(label(withIntroductions(['a', 'b', 'N', 'c', 'd', 'e', 'f'], isNew))).toBe('a b +N c d e N f');
  });

  it('spaces several new items: each test comes three or more steps after its introduction', () => {
    expect(label(withIntroductions(['A', 'B', 'c', 'd', 'e'], isNew))).toBe('+A +B c d A B e');
  });

  it('puts the tests at the end when the session is short', () => {
    expect(label(withIntroductions(['A', 'b'], isNew))).toBe('+A b A');
    expect(label(withIntroductions(['A', 'B'], isNew))).toBe('+A +B A B');
  });

  it('works when every item is new', () => {
    expect(label(withIntroductions(['A', 'B', 'C', 'D', 'E'], isNew))).toBe('+A +B +C +D A B C D +E E');
  });
});

describe('sessionProgress', () => {
  it('counts cards, not steps: an introduction and its test share a number', () => {
    const keys = withIntroductions(['a', 'N', 'c', 'd', 'e'], isNew).map((s) => s.item);
    // Steps: a +N c d e N (6 steps, 5 cards).
    expect(keys).toEqual(['a', 'N', 'c', 'd', 'e', 'N']);
    const at = (index: number, rated: string[]) => sessionProgress(keys, index, new Set(rated));
    expect(at(0, [])).toEqual({ position: 1, total: 5, again: false });
    expect(at(1, ['a'])).toEqual({ position: 2, total: 5, again: false });
    expect(at(4, ['a', 'c', 'd'])).toEqual({ position: 4, total: 5, again: false });
    expect(at(5, ['a', 'c', 'd', 'e'])).toEqual({ position: 5, total: 5, again: false });
  });

  it('does not grow the total for an Again repeat, and flags it', () => {
    const keys = ['a', 'b', 'c', 'a'];
    expect(sessionProgress(keys, 1, new Set(['a']))).toEqual({ position: 2, total: 3, again: false });
    expect(sessionProgress(keys, 3, new Set(['a', 'b', 'c']))).toEqual({ position: 3, total: 3, again: true });
  });

  it('caps the position at the total and copes with an empty round', () => {
    expect(sessionProgress(['a'], 0, new Set(['a', 'x']))).toMatchObject({ position: 1, total: 1 });
    expect(sessionProgress([], 0, new Set())).toEqual({ position: 0, total: 0, again: false });
  });
});
