import { inLocalDay, localDateString, localDayBounds } from '../dates';

describe('localDayBounds', () => {
  it('runs from local midnight to the next local midnight, for every day of a year', () => {
    for (let i = 0; i < 366; i++) {
      const day = localDateString(new Date(2026, 0, 1 + i, 12));
      const { start, end } = localDayBounds(day);
      const next = localDayBounds(localDateString(new Date(2026, 0, 2 + i, 12)));
      expect(end).toBe(next.start);
      expect(localDateString(new Date(start))).toBe(day);
      expect(localDateString(new Date(new Date(end).getTime() - 1))).toBe(day);
      expect(localDateString(new Date(end))).not.toBe(day);
    }
  });

  it('is 23 and 25 hours long on the daylight saving days (in a time zone that has them)', () => {
    const hours = (day: string) => {
      const { start, end } = localDayBounds(day);
      return (new Date(end).getTime() - new Date(start).getTime()) / 3_600_000;
    };
    if (process.env.TZ === 'America/Los_Angeles') {
      expect(hours('2026-03-08')).toBe(23);
      expect(hours('2026-11-01')).toBe(25);
    }
    if (process.env.TZ === 'Pacific/Auckland') {
      expect(hours('2026-09-27')).toBe(23);
      expect(hours('2026-04-05')).toBe(25);
    }
    expect(hours('2026-06-15')).toBe(24);
  });

  it('writes the range as SQL over the column', () => {
    const { start, end } = localDayBounds('2026-11-19');
    expect(inLocalDay('r.reviewed_at', '2026-11-19')).toBe(`(r.reviewed_at >= '${start}' AND r.reviewed_at < '${end}')`);
  });
});
