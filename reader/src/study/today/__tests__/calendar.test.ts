import { describe, expect, it } from 'vitest';

import { calendarLevel, calendarMonths, calendarWeekCount, calendarWeeks } from '../calendar';

describe('calendarWeeks', () => {
  // Wednesday 28 October 2026, local time.
  const today = new Date(2026, 9, 28, 15, 0);

  it('gives Monday-first weeks ending with this week, later days without a count', () => {
    const weeks = calendarWeeks(new Map([['2026-10-27', 12], ['2026-10-19', 3]]), today, 2);
    expect(weeks).toHaveLength(2);
    expect(weeks[0].map((d) => d.date)).toEqual(['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25']);
    expect(weeks[0][0].count).toBe(3);
    expect(weeks[1][0].date).toBe('2026-10-26');
    expect(weeks[1][1].count).toBe(12);
    expect(weeks[1][2]).toEqual({ date: '2026-10-28', count: 0 });
    expect(weeks[1][3]).toEqual({ date: '2026-10-29', count: null });
  });

  it('starts the week on Monday when today is a Sunday', () => {
    const sunday = new Date(2026, 10, 1, 9, 0);
    const [week] = calendarWeeks(new Map(), sunday, 1);
    expect(week[0].date).toBe('2026-10-26');
    expect(week[6]).toEqual({ date: '2026-11-01', count: 0 });
  });
});

describe('calendarLevel', () => {
  it('shades against the busiest day, any review at least level 1', () => {
    expect(calendarLevel(0, 40)).toBe(0);
    expect(calendarLevel(1, 40)).toBe(1);
    expect(calendarLevel(20, 40)).toBe(2);
    expect(calendarLevel(40, 40)).toBe(4);
    expect(calendarLevel(5, 0)).toBe(0);
  });
});

describe('calendarWeekCount', () => {
  const today = new Date(2026, 9, 28, 15, 0);

  it('shows 12 weeks until the first review is older than that', () => {
    expect(calendarWeekCount(new Map(), today)).toBe(12);
    expect(calendarWeekCount(new Map([['2026-10-20', 4]]), today)).toBe(12);
  });

  it('starts at the week of the first review, up to 26 weeks', () => {
    expect(calendarWeekCount(new Map([['2026-07-20', 4]]), today)).toBe(15);
    expect(calendarWeekCount(new Map([['2026-01-05', 4], ['2026-10-01', 2]]), today)).toBe(26);
  });

  it('ignores days without reviews', () => {
    expect(calendarWeekCount(new Map([['2026-01-05', 0], ['2026-09-30', 2]]), today)).toBe(12);
  });
});

describe('calendarMonths', () => {
  const weeks = (today: Date, n: number) => calendarWeeks(new Map(), today, n);

  it('names the first week of each month', () => {
    // Weeks of 7, 14, 21, 28 September and 5 October 2026.
    expect(calendarMonths(weeks(new Date(2026, 9, 7), 5))).toEqual(['Sept', '', '', '', 'Oct']);
  });

  it('leaves the first column unnamed when the next one starts another month', () => {
    // Weeks of 28 September, 5 and 12 October 2026.
    expect(calendarMonths(weeks(new Date(2026, 9, 14), 3))).toEqual(['', 'Oct', '']);
  });
});
