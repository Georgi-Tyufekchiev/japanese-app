import { activeDays, addDays, buildStudyCalendar, studyLevel, weeklyTotals, weekStart } from '../history';

describe('dates', () => {
  it('adds days across months and finds the Monday of a week', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(weekStart('2026-10-21')).toBe('2026-10-19'); // Wednesday -> Monday
    expect(weekStart('2026-10-25')).toBe('2026-10-19'); // Sunday belongs to the same week
    expect(weekStart('2026-10-19')).toBe('2026-10-19');
  });
});

describe('studyLevel', () => {
  it('shades by number of reviews', () => {
    expect([0, 1, 9, 10, 24, 25, 49, 50, 300].map(studyLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
});

describe('buildStudyCalendar', () => {
  const counts = { '2026-10-20': 12, '2026-10-21': 3, '2026-10-12': 60 };
  const calendar = buildStudyCalendar(counts, '2026-10-21', 3);

  it('has one Monday-first column per week, the last being this week', () => {
    expect(calendar).toHaveLength(3);
    expect(calendar.every((column) => column.length === 7)).toBe(true);
    expect(calendar[0][0].date).toBe('2026-10-05');
    expect(calendar[2][0].date).toBe('2026-10-19');
  });

  it('marks counts, levels and days still to come', () => {
    expect(calendar[2][1]).toEqual({ date: '2026-10-20', count: 12, level: 2, future: false });
    expect(calendar[2][2].future).toBe(false);
    expect(calendar[2][3].future).toBe(true);
    expect(calendar[1][0].level).toBe(4);
  });
});

describe('weeklyTotals and activeDays', () => {
  const counts = { '2026-10-20': 12, '2026-10-21': 3, '2026-10-12': 60 };
  it('sums each week', () => {
    expect(weeklyTotals(counts, '2026-10-21', 2)).toEqual([
      { weekStart: '2026-10-12', total: 60 },
      { weekStart: '2026-10-19', total: 15 },
    ]);
  });
  it('counts days with reviews', () => {
    expect(activeDays(counts, '2026-10-21', 7)).toBe(2);
    expect(activeDays(counts, '2026-10-21', 10)).toBe(3);
  });
});
