import { describe, expect, it } from 'vitest';

import { VEILS, timeOfDay, weatherFor } from '../life';

describe('time of day', () => {
  it('follows the clock, and dark mode is always night', () => {
    expect([4, 5, 7, 8, 16, 17, 19, 20, 23].map((h) => timeOfDay(h, false))).toEqual([
      'night', 'morning', 'morning', 'day', 'day', 'dusk', 'dusk', 'night', 'night',
    ]);
    expect(timeOfDay(12, true)).toBe('night');
  });

  it('is darkest at night, with lanterns and stars, and plain by day', () => {
    expect(VEILS.day.opacity).toBe(0);
    expect(VEILS.night.opacity).toBeGreaterThan(VEILS.dusk.opacity);
    expect(VEILS.night.stars && !VEILS.dusk.stars).toBe(true);
    expect(VEILS.day.glow).toBe(0);
  });
});

describe('weather', () => {
  it('is the same for a date and mostly fair over a year', () => {
    expect(weatherFor('2026-11-01')).toBe(weatherFor('2026-11-01'));
    const days = Array.from({ length: 365 }, (_, i) => weatherFor(new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)));
    const count = (w: string) => days.filter((d) => d === w).length;
    expect(count('fair')).toBeGreaterThan(200);
    expect(count('rain')).toBeGreaterThan(30);
    expect(count('wind')).toBeGreaterThan(10);
  });
});
