import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

import { addLookup, frequentLookups, LOOKUP_GAP_MS } from '../lookups';

describe('the lookup tally (Looked up 3+)', () => {
  it('counts a word each time its popup is opened, but a hover passing back over it within a minute is one lookup', () => {
    let l = addLookup({}, 7, 1000);
    expect(l[7]).toEqual({ n: 1, at: 1000 });
    expect(addLookup(l, 7, 1000 + LOOKUP_GAP_MS - 1)).toBe(l);
    l = addLookup(l, 7, 1000 + LOOKUP_GAP_MS);
    expect(l[7].n).toBe(2);
    expect(addLookup(l, 8, 5)[8].n).toBe(1);
  });

  it('lists words looked up 3+ times, most first, keeping only the ones asked for', () => {
    const l = { 1: { n: 2, at: 9 }, 2: { n: 3, at: 1 }, 3: { n: 5, at: 1 }, 4: { n: 3, at: 8 }, 5: { n: 9, at: 1 } };
    expect(frequentLookups(l, (id) => id !== 5, 10)).toEqual([
      { wordId: 3, n: 5 },
      { wordId: 4, n: 3 },
      { wordId: 2, n: 3 },
    ]);
    expect(frequentLookups(l, () => true, 1)).toEqual([{ wordId: 5, n: 9 }]);
    expect(frequentLookups(l, () => true, 10, 2).map((r) => r.wordId)).toContain(1);
  });

  it('stays small: past the cap the least looked up go first', () => {
    let l = {};
    for (let i = 1; i <= 3001; i++) l = addLookup(l, i, i);
    expect(Object.keys(l).length).toBe(3000);
    expect(Object.keys(l)).not.toContain('1');
  });
});
