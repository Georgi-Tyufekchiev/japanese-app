import { computeStreak, dayIndex, estimateMinutes } from '../today';

describe('computeStreak', () => {
  it('counts consecutive days ending today', () => {
    expect(computeStreak(['2026-10-21', '2026-10-20', '2026-10-19', '2026-10-17'], '2026-10-21')).toEqual({
      days: 3,
      activeToday: true,
    });
  });

  it('keeps yesterday’s streak alive before today’s first review', () => {
    expect(computeStreak(['2026-10-20', '2026-10-19'], '2026-10-21')).toEqual({ days: 2, activeToday: false });
  });

  it('breaks after a whole day without study, across month ends', () => {
    expect(computeStreak(['2026-10-19'], '2026-10-21').days).toBe(0);
    expect(computeStreak(['2026-11-01', '2026-10-31', '2026-10-30'], '2026-11-01').days).toBe(3);
    expect(computeStreak([], '2026-10-21')).toEqual({ days: 0, activeToday: false });
  });
});

describe('dayIndex', () => {
  it('is stable for a date and varies across dates', () => {
    expect(dayIndex('2026-10-21', 100)).toBe(dayIndex('2026-10-21', 100));
    const week = ['2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25'].map((d) => dayIndex(d, 1000));
    expect(new Set(week).size).toBe(week.length);
    for (const i of week) expect(i).toBeGreaterThanOrEqual(0);
    expect(dayIndex('2026-10-21', 0)).toBe(0);
  });
});

describe('estimateMinutes', () => {
  it('rounds to whole minutes, at least one when there is work', () => {
    expect(estimateMinutes(0, 0)).toBe(0);
    expect(estimateMinutes(0, 2)).toBe(1);
    expect(estimateMinutes(12, 30)).toBe(13);
  });
});
