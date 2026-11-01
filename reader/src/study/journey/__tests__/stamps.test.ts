import { describe, expect, it } from 'vitest';

import { placeAt, TOTAL_LEGS } from '@/utils/roads';
import type { CatState } from '@/utils/journey';

import { CATALOGUE } from '../../../shop/catalogue';
import { STATION_POINTS, pointAt } from '../route';
import { stampLook, stockByStation, tamaOnRoute } from '../stamps';

const at = (leg: number) => placeAt(leg);
const away = (leg: number): CatState => ({ kind: 'away', next: at(leg + 1) });

describe('stampLook', () => {
  it('is the same every time and stays inside its bounds', () => {
    for (let i = 0; i <= TOTAL_LEGS; i++) {
      const look = stampLook(i);
      expect(look).toEqual(stampLook(i));
      expect(Math.abs(look.tilt)).toBeLessThanOrEqual(8);
      expect(look.ink).toBeGreaterThanOrEqual(0.8);
      expect(look.ink).toBeLessThanOrEqual(0.95);
      expect(look.size).toBeGreaterThanOrEqual(0.94);
      expect(look.size).toBeLessThanOrEqual(1.06);
    }
  });

  it('does not press every seal alike', () => {
    expect(new Set(Array.from({ length: 10 }, (_, i) => stampLook(i).tilt.toFixed(2))).size).toBeGreaterThan(5);
  });
});

describe('tamaOnRoute', () => {
  it('sits at 日本橋 with nothing walked', () => {
    const tama = tamaOnRoute({ kind: 'home', place: at(0) }, 0, 0.5);
    expect(tama).toMatchObject({ pose: 'sit', postcard: false, station: 0 });
    expect(tama.at).toEqual(STATION_POINTS[0]);
  });

  it('walks the next leg through the day while away, never quite arriving', () => {
    const start = tamaOnRoute(away(7), 7, 0);
    const noon = tamaOnRoute(away(7), 7, 0.5);
    const late = tamaOnRoute(away(7), 7, 1);
    expect(start.pose).toBe('walk');
    expect(start.at).toEqual(STATION_POINTS[7]);
    expect(noon.at).toEqual(pointAt(7, 0.46));
    expect(noon.at.x).toBeLessThan(STATION_POINTS[7].x);
    expect(late.at).not.toEqual(STATION_POINTS[8]);
    expect(late.at.x).toBeGreaterThan(STATION_POINTS[8].x);
  });

  it('sits at the station with the postcard when back, and without it when ready or resting', () => {
    expect(tamaOnRoute({ kind: 'back', place: at(12) }, 12, 0.3)).toMatchObject({ pose: 'sit', postcard: true, station: 12 });
    expect(tamaOnRoute({ kind: 'ready', next: at(13) }, 12, 0.3)).toMatchObject({ pose: 'sit', postcard: false, station: 12 });
    const end = tamaOnRoute({ kind: 'rest', place: at(TOTAL_LEGS) }, TOTAL_LEGS, 0.9);
    expect(end.at).toEqual(STATION_POINTS[TOTAL_LEGS]);
    expect(end.pose).toBe('sit');
  });

  it('stays put when every road is walked, even if away', () => {
    expect(tamaOnRoute(away(TOTAL_LEGS), TOTAL_LEGS, 0.5).pose).toBe('sit');
  });
});

describe('stockByStation', () => {
  it('counts what arrives at each station and ignores the opening stock and what is not built', () => {
    const all = stockByStation(() => true);
    const total = [...all.values()].reduce((a, b) => a + b, 0);
    expect(total).toBe(CATALOGUE.filter((item) => item.station > 0).length);
    expect(all.has(0)).toBe(false);
    expect(stockByStation(() => false).size).toBe(0);
    const themes = stockByStation((item) => item.kind === 'theme');
    expect([...themes.values()].reduce((a, b) => a + b, 0)).toBe(CATALOGUE.filter((item) => item.station > 0 && item.kind === 'theme').length);
  });
});
