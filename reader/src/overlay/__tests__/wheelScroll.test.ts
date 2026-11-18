import { describe, expect, it } from 'vitest';

import { wheelPixels } from '../wheelScroll';

describe('wheelPixels', () => {
  it('takes pixels as they are, lines as 16 px and pages as the card height', () => {
    expect(wheelPixels(100, 0, 300)).toBe(100);
    expect(wheelPixels(3, 1, 300)).toBe(48);
    expect(wheelPixels(1, 2, 300)).toBe(300);
  });
});
