import { describe, expect, it } from 'vitest';

import { whereMet } from '../met';

describe('where a word was met', () => {
  const tally = { 7: { 'youtube:a': 2, 'applemusic:b': 5, 'netflix:c': 5 }, 8: { 'youtube:a': 1 } };
  const titles = new Map([
    ['youtube:a', 'A show · Episode 1'],
    ['applemusic:b', 'Wah Wah Wah · MISAMO'],
  ]);

  it('lists the sources by lines, titled from the watch log, and adds the lines up', () => {
    const met = whereMet(7, tally, { 7: { n: 4, at: 1000 } }, titles);
    expect(met.sources.map((s) => [s.label, s.lines])).toEqual([
      ['A Netflix title', 5],
      ['Wah Wah Wah · MISAMO', 5],
      ['A show · Episode 1', 2],
    ]);
    expect(met.lines).toBe(12);
    expect(met.lookups).toBe(4);
    expect(met.lastLookup).toBe(1000);
  });

  it('is empty for a word that was never met or looked up, and never shows a raw id', () => {
    const met = whereMet(99, tally, {}, titles);
    expect(met).toEqual({ sources: [], lines: 0, lookups: 0, lastLookup: null });
    expect(whereMet(8, tally, {}, new Map()).sources[0].label).toBe('A YouTube video');
  });
});
