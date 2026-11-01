import { describe, expect, it } from 'vitest';

import { emptyStats, knownGain, knownSeries, validateStats, weeklyTotals, withSnapshot } from '../statsFile';

const at = (s: string) => new Date(`${s}T12:00:00`);

describe('stats history', () => {
  it('keeps the last snapshot of a day and returns the same object when nothing changed', () => {
    const a = withSnapshot(emptyStats(), '2026-11-01', { known: 10, words: 20 });
    expect(withSnapshot(a, '2026-11-01', { known: 10, words: 20 })).toBe(a);
    expect(withSnapshot(a, '2026-11-01', { known: 12, words: 20 }).days['2026-11-01'].known).toBe(12);
  });

  it('carries the last count over days without a snapshot, and starts at the first one', () => {
    let s = withSnapshot(emptyStats(), '2026-10-29', { known: 100, words: 150 });
    s = withSnapshot(s, '2026-11-01', { known: 110, words: 160 });
    const points = knownSeries(s, at('2026-11-01'), 5);
    expect(points.map((p) => [p.day, p.known, p.measured])).toEqual([
      ['2026-10-29', 100, true],
      ['2026-10-30', 100, false],
      ['2026-10-31', 100, false],
      ['2026-11-01', 110, true],
    ]);
    expect(knownGain(points)).toBe(10);
  });

  it('seeds from a snapshot older than the window', () => {
    const s = withSnapshot(emptyStats(), '2026-01-01', { known: 40, words: 40 });
    const points = knownSeries(s, at('2026-11-01'), 3);
    expect(points.map((p) => p.known)).toEqual([40, 40, 40]);
    expect(points.every((p) => !p.measured)).toBe(true);
  });

  it('has no points before any snapshot', () => {
    expect(knownSeries(emptyStats(), at('2026-11-01'), 7)).toEqual([]);
    expect(knownGain([])).toBe(0);
  });

  it('drops damaged days and rejects a foreign file', () => {
    const ok = validateStats({ version: 1, days: { '2026-11-01': { known: 3, words: 4 }, bad: { known: 1, words: 1 }, '2026-11-02': { known: -1, words: 2 } } });
    expect(Object.keys(ok.days)).toEqual(['2026-11-01']);
    expect(() => validateStats({ version: 2, days: {} })).toThrow();
    expect(() => validateStats(null)).toThrow();
  });

  it('totals per week, Monday first, ending with this week', () => {
    // 2026-11-01 is a Sunday: its week starts Monday 2026-10-26.
    const perDay = new Map([['2026-10-26', 2], ['2026-11-01', 3], ['2026-10-25', 5]]);
    const weeks = weeklyTotals(perDay, at('2026-11-01'), 2);
    expect(weeks).toEqual([{ start: '2026-10-19', count: 5 }, { start: '2026-10-26', count: 5 }]);
  });
});
