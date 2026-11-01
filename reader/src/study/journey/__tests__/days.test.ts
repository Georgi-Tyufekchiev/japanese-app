import { describe, expect, it } from 'vitest';

import { reachedOn } from '../days';

describe('reachedOn', () => {
  it('dates a station by the study day that set Tama off', () => {
    const days = ['2026-10-01', '2026-10-02', '2026-10-05'];
    expect(reachedOn(days, 0)).toBeNull();
    expect(reachedOn(days, 1)).toBe('2026-10-01');
    expect(reachedOn(days, 3)).toBe('2026-10-05');
    expect(reachedOn(days, 4)).toBeNull();
  });
});
