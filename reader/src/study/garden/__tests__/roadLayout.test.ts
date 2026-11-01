import { describe, expect, it } from 'vitest';

import { TOTAL_LEGS } from '@/utils/roads';

import { scrollLayout } from '../layout';
import { ROAD_LEAD, STATION_GAP, reachedOn, roadWidth, roadY, ROAD_Y, stationX, stationsInView, tamaRoadX } from '../roadLayout';

const road = { x: 3000, width: roadWidth() };

describe('the road', () => {
  it('puts a station every gap along it, the last inside the road', () => {
    expect(stationX(road, 0)).toBe(3000 + ROAD_LEAD);
    expect(stationX(road, 5) - stationX(road, 4)).toBe(STATION_GAP);
    expect(stationX(road, TOTAL_LEGS)).toBeLessThan(road.x + road.width);
  });

  it('wanders around its middle line', () => {
    for (let x = 0; x < 20000; x += 137) expect(Math.abs(roadY(x) - ROAD_Y)).toBeLessThan(14);
  });

  it('finds the stations in view', () => {
    const seen = stationsInView(road, stationX(road, 10) - 50, stationX(road, 12) + 50);
    expect(seen).toEqual(expect.arrayContaining([10, 11, 12]));
    expect(seen.length).toBeLessThanOrEqual(5);
    expect(stationsInView(road, 0, 2000)).toEqual([]);
    expect(stationsInView(road, stationX(road, TOTAL_LEGS) - 100, stationX(road, TOTAL_LEGS) + 100)).toContain(TOTAL_LEGS);
    expect(stationsInView(road, stationX(road, TOTAL_LEGS) + 600, stationX(road, TOTAL_LEGS) + 4000)).toEqual([]);
  });

  it('walks Tama between stations by the time of day, and rests at a station otherwise', () => {
    const at = stationX(road, 7);
    expect(tamaRoadX(road, 7, false, 0.5)).toBe(at);
    expect(tamaRoadX(road, 7, true, 0)).toBe(at);
    const noon = tamaRoadX(road, 7, true, 0.5);
    expect(noon).toBeGreaterThan(at);
    expect(tamaRoadX(road, 7, true, 1)).toBeLessThan(stationX(road, 8));
    expect(tamaRoadX(road, TOTAL_LEGS, true, 0.5)).toBe(stationX(road, TOTAL_LEGS));
  });

  it('dates a station by the study day that set Tama off', () => {
    const days = ['2026-10-01', '2026-10-02', '2026-10-05'];
    expect(reachedOn(days, 0)).toBeNull();
    expect(reachedOn(days, 1)).toBe('2026-10-01');
    expect(reachedOn(days, 3)).toBe('2026-10-05');
    expect(reachedOn(days, 4)).toBeNull();
  });
});

describe('the scroll with the road', () => {
  it('keeps the garden’s width for the overview and adds the road after the gate', () => {
    const layout = scrollLayout([]);
    const gate = layout.zones[layout.zones.length - 1];
    expect(layout.width).toBe(gate.x + gate.width);
    expect(layout.road.x).toBe(layout.width);
    expect(layout.sceneWidth).toBe(layout.width + layout.road.width);
  });
});
