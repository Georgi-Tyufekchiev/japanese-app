import { describe, expect, it } from 'vitest';

import { TOTAL_LEGS } from '@/utils/roads';
import { TOKAIDO } from '@/utils/tokaido';

import { PAPER, STATION_GEO, STATION_POINTS, nearestStation, pointAt, routePath, stepStation } from '../route';

describe('the route map', () => {
  it('has a position for every station', () => {
    expect(STATION_GEO).toHaveLength(TOKAIDO.length);
    expect(STATION_POINTS).toHaveLength(TOTAL_LEGS + 1);
  });

  it('runs from 日本橋 in the east to 京都 in the west, never turning back east', () => {
    expect(TOKAIDO[0].name).toBe('日本橋');
    expect(TOKAIDO[TOTAL_LEGS].name).toBe('京都');
    for (let i = 1; i < STATION_GEO.length; i++) expect(STATION_GEO[i][1], TOKAIDO[i].name).toBeLessThan(STATION_GEO[i - 1][1]);
  });

  it('keeps every station, and the curve between them, inside the paper', () => {
    for (const p of STATION_POINTS) {
      expect(p.x).toBeGreaterThan(60);
      expect(p.x).toBeLessThan(PAPER.width - 60);
      expect(p.y).toBeGreaterThan(60);
      expect(p.y).toBeLessThan(PAPER.height - 160);
    }
    for (let leg = 0; leg < TOTAL_LEGS; leg++) {
      for (let t = 0; t <= 1; t += 0.1) {
        const p = pointAt(leg, t);
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(PAPER.width);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(PAPER.height);
      }
    }
  });

  it('is about three times as wide as it is tall', () => {
    const xs = STATION_POINTS.map((p) => p.x);
    const ys = STATION_POINTS.map((p) => p.y);
    const ratio = (Math.max(...xs) - Math.min(...xs)) / (Math.max(...ys) - Math.min(...ys));
    expect(ratio).toBeGreaterThan(2.5);
    expect(ratio).toBeLessThan(4.5);
  });

  it('is at a station at the start of a leg and at the next one at its end', () => {
    expect(pointAt(7, 0)).toEqual(STATION_POINTS[7]);
    const end = pointAt(7, 1);
    expect(end.x).toBeCloseTo(STATION_POINTS[8].x, 6);
    expect(end.y).toBeCloseTo(STATION_POINTS[8].y, 6);
    expect(pointAt(TOTAL_LEGS, 0.5)).toEqual(STATION_POINTS[TOTAL_LEGS]);
    expect(pointAt(-3, 0.5)).toEqual(STATION_POINTS[0]);
    const mid = pointAt(7, 0.5);
    expect(mid.x).toBeLessThan(STATION_POINTS[7].x);
    expect(mid.x).toBeGreaterThan(STATION_POINTS[8].x);
  });

  it('draws the route as one curve per leg', () => {
    expect(routePath(3, 3)).toBe('');
    expect(routePath(5, 2)).toBe('');
    expect((routePath(0, 1).match(/C/g) ?? []).length).toBe(1);
    expect((routePath(0, TOTAL_LEGS).match(/C/g) ?? []).length).toBe(TOTAL_LEGS);
    expect(routePath(0, 99)).toBe(routePath(0, TOTAL_LEGS));
  });

  it('finds the nearest station', () => {
    for (const i of [0, 10, 29, 54]) expect(nearestStation(STATION_POINTS[i].x + 1, STATION_POINTS[i].y - 1)).toBe(i);
  });

  it('steps along the route and stops at the ends', () => {
    expect(stepStation(0, -1)).toBe(0);
    expect(stepStation(0, 1)).toBe(1);
    expect(stepStation(TOTAL_LEGS, 1)).toBe(TOTAL_LEGS);
    expect(stepStation(10, -1)).toBe(9);
  });
});
