import { isLeitnerDue, LEITNER_DUE_DATE_SQL, nextLeitnerBox } from '../leitner';

describe('nextLeitnerBox', () => {
  it('promotes one box on a pass, capped at 5', () => {
    expect(nextLeitnerBox(1, true)).toBe(2);
    expect(nextLeitnerBox(4, true)).toBe(5);
    expect(nextLeitnerBox(5, true)).toBe(5);
  });

  it('starts a New kanji in box 2 on a pass and box 1 on a fail', () => {
    expect(nextLeitnerBox(null, true)).toBe(2);
    expect(nextLeitnerBox(null, false)).toBe(1);
  });

  it('demotes to box 1 on a fail', () => {
    expect(nextLeitnerBox(5, false)).toBe(1);
    expect(nextLeitnerBox(1, false)).toBe(1);
  });
});

describe('isLeitnerDue', () => {
  const at = (day: number, hour: number) => new Date(2026, 9, day, hour);

  it('counts local calendar days, not 24-hour periods', () => {
    // Reviewed late in the evening, box 1 is due the next morning.
    expect(isLeitnerDue(1, at(20, 23), at(21, 7))).toBe(true);
    expect(isLeitnerDue(1, at(20, 8), at(20, 23))).toBe(false);
  });

  it('uses each box interval', () => {
    expect(isLeitnerDue(2, at(10, 12), at(12, 12))).toBe(false);
    expect(isLeitnerDue(2, at(10, 12), at(13, 12))).toBe(true);
    expect(isLeitnerDue(5, at(1, 12), at(30, 12))).toBe(false);
    expect(isLeitnerDue(5, at(1, 12), new Date(2026, 9, 31, 12))).toBe(true);
  });

  it('treats an unreadable timestamp as due', () => {
    expect(isLeitnerDue(3, 'not a date')).toBe(true);
  });

  it('builds a CASE over every box for SQL', () => {
    expect(LEITNER_DUE_DATE_SQL).toContain('WHEN 1 THEN 1');
    expect(LEITNER_DUE_DATE_SQL).toContain('WHEN 5 THEN 30');
  });
});
