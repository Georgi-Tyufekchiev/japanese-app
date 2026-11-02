import { describe, expect, it } from 'vitest';

import { brightness } from '../pageTheme';

describe('brightness', () => {
  it('tells YouTube\'s dark and light pages apart', () => {
    expect(brightness('rgb(15, 15, 15)')).toBeLessThan(0.4);
    expect(brightness('rgb(255, 255, 255)')).toBeGreaterThan(0.9);
  });

  it('has no opinion about a transparent or unreadable colour', () => {
    expect(brightness('rgba(0, 0, 0, 0)')).toBeNull();
    expect(brightness('transparent')).toBeNull();
  });
});
