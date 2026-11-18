import { describe, expect, it } from 'vitest';

import { scrollTarget } from '../scrollWithin';

describe('scrollTarget', () => {
  it('centres a line in the list', () => {
    expect(scrollTarget(1000, 1040, 0, 400, 'center')).toBe(820);
  });

  it('never goes above the start of the list', () => {
    expect(scrollTarget(20, 60, 0, 400, 'center')).toBe(0);
  });

  it('leaves a line that is in view alone when nearest', () => {
    expect(scrollTarget(100, 140, 50, 400, 'nearest')).toBeNull();
  });

  it('brings a line above or below the view in, by the least', () => {
    expect(scrollTarget(100, 140, 300, 400, 'nearest')).toBe(100);
    expect(scrollTarget(900, 940, 300, 400, 'nearest')).toBe(540);
  });
});
