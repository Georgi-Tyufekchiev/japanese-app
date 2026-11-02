import { BACKLOG_PER_NEW, newUnderBacklog } from '@/types/review';

describe('newUnderBacklog', () => {
  it('keeps the allowance, halves it past the backlog, and stops new ones past twice that', () => {
    const limit = BACKLOG_PER_NEW * 10;
    expect(newUnderBacklog(10, limit, 10)).toBe(10);
    expect(newUnderBacklog(10, limit + 1, 10)).toBe(5);
    expect(newUnderBacklog(7, limit + 1, 10)).toBe(3);
    expect(newUnderBacklog(10, 2 * limit + 1, 10)).toBe(0);
    expect(newUnderBacklog(0, 2 * limit + 1, 0)).toBe(0);
  });
});
