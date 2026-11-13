import { seasonFor } from '../seasons';

describe('seasonFor', () => {
  it('follows the calendar months', () => {
    expect(seasonFor('2026-02-28')).toBe('winter');
    expect(seasonFor('2026-03-01')).toBe('spring');
    expect(seasonFor('2026-05-31')).toBe('spring');
    expect(seasonFor('2026-06-01')).toBe('summer');
    expect(seasonFor('2026-10-26')).toBe('autumn');
    expect(seasonFor('2026-12-01')).toBe('winter');
    expect(seasonFor('2027-01-15')).toBe('winter');
  });
});
