import { describe, expect, it } from 'vitest';

import { TOKAIDO } from '@/utils/tokaido';

import { PER_SPREAD, SPREADS, legsToGo, spreadOf, spreadStations, turn } from '../book';

describe('the stamp book', () => {
  it('holds every station once, four to a spread, in order', () => {
    const seen: number[] = [];
    for (let s = 0; s < SPREADS; s++) {
      const { left, right } = spreadStations(s);
      seen.push(...left, ...right);
      expect(left.length + right.length).toBeLessThanOrEqual(PER_SPREAD);
    }
    expect(seen).toEqual(TOKAIDO.map((_, i) => i));
  });

  it('puts a station on the spread that shows it', () => {
    for (let i = 0; i < TOKAIDO.length; i++) {
      const { left, right } = spreadStations(spreadOf(i));
      expect([...left, ...right]).toContain(i);
    }
    expect(spreadOf(0)).toBe(0);
    expect(spreadOf(4)).toBe(1);
    expect(spreadOf(TOKAIDO.length - 1)).toBe(SPREADS - 1);
  });

  it('turns a page and stops at the covers', () => {
    expect(turn(3, 1)).toBe(4);
    expect(turn(3, -1)).toBe(2);
    expect(turn(0, -1)).toBe(0);
    expect(turn(SPREADS - 1, 1)).toBe(SPREADS - 1);
  });

  it('counts the legs left to a blank page', () => {
    expect(legsToGo(10, 7)).toBe(3);
    expect(legsToGo(7, 7)).toBe(0);
    expect(legsToGo(3, 7)).toBe(0);
  });
});
