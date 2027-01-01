import { describe, expect, it } from 'vitest';

import { gridStep } from '../gridStep';

describe('stepping through the kanji grid', () => {
  it('moves by one sideways and by a row up and down, staying inside', () => {
    expect(gridStep(-1, 'ArrowRight', 4, 10)).toBe(0);
    expect(gridStep(9, 'ArrowRight', 4, 10)).toBe(9);
    expect(gridStep(1, 'ArrowDown', 4, 10)).toBe(5);
    expect(gridStep(7, 'ArrowDown', 4, 10)).toBe(7);
    expect(gridStep(2, 'ArrowUp', 4, 10)).toBe(2);
    expect(gridStep(2, 'a', 4, 10)).toBeNull();
  });
});
