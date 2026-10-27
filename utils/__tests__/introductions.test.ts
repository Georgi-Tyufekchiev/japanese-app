import { withIntroductions } from '@/utils/introductions';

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
