import { describe, expect, it } from 'vitest';

import type { Plant } from '@/utils/garden';

import { VEILS, changesSince, parseSnapshot, snapshotOf, timeOfDay, weatherFor } from '../life';

const plant = (kanjiId: number, box: 1 | 2 | 3 | 4 | 5, thirsty = false): Plant => ({
  kanjiId,
  literal: String.fromCodePoint(kanjiId),
  jlpt: 5,
  box,
  thirsty,
  tricky: false,
  lastReview: null,
});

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

describe('changes since the last visit', () => {
  const before = snapshotOf([plant(1, 2), plant(2, 3, true), plant(3, 5), plant(4, 4)]);

  it('shows nothing on the first visit', () => {
    const none = changesSince(null, [plant(1, 2)]);
    expect([none.added, none.grew, none.watered, none.graduated].every((s) => s.size === 0)).toBe(true);
  });

  it('finds new seeds, growth, watering and graduation', () => {
    const now = [plant(1, 3), plant(2, 3, false), plant(3, 5), plant(4, 5), plant(5, 1)];
    const changes = changesSince(before, now);
    expect([...changes.added]).toEqual([5]);
    expect([...changes.grew].sort()).toEqual([1, 4]);
    expect([...changes.watered]).toEqual([2]);
    expect([...changes.graduated]).toEqual([4]);
  });

  it('does not animate a demotion or a plant that stayed', () => {
    const changes = changesSince(before, [plant(1, 1), plant(2, 3, true), plant(3, 5), plant(4, 4)]);
    expect([changes.added, changes.grew, changes.watered, changes.graduated].every((s) => s.size === 0)).toBe(true);
  });

  it('reads a stored snapshot, or nothing', () => {
    expect(parseSnapshot(JSON.stringify(before))).toEqual(before);
    expect(parseSnapshot(null)).toBeNull();
    expect(parseSnapshot('not json')).toBeNull();
    expect(parseSnapshot('[1]')).toBeNull();
  });
});
