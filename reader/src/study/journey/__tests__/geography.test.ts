import { describe, expect, it } from 'vitest';

import { TOKAIDO } from '@/utils/tokaido';

import { FERRY_LEG, FUJI, LAKES, MOUNTAINS, RIVERS, SEA_LABELS, isInLake, isSea, isSeaAt, seaPoints, smoothPath } from '../geography';
import { PAPER, STATION_GEO, project } from '../route';

describe('the geography of the map', () => {
  it('keeps every station on land, and out of the lakes', () => {
    STATION_GEO.forEach(([lat, lon], i) => {
      expect(isSea(lat, lon), TOKAIDO[i].name).toBe(false);
      for (const lake of LAKES) expect(isInLake(lake.name, lat, lon), `${TOKAIDO[i].name} in ${lake.name}`).toBe(false);
    });
  });

  it('has the sea in the south and the Pacific at the bottom of the paper', () => {
    expect(isSea(34.4, 138.0)).toBe(true);
    expect(isSea(34.3, 136.6)).toBe(true);
    expect(isSea(35.4, 138.0)).toBe(false);
    expect(isSeaAt(PAPER.width / 2, PAPER.height - 10)).toBe(true);
  });

  it('puts water where the road crosses it: Edo Bay, Sagami Bay, Suruga Bay, Ise Bay', () => {
    expect(isSea(35.5, 139.85)).toBe(true);
    expect(isSea(35.0, 139.4)).toBe(true);
    expect(isSea(34.9, 138.6)).toBe(true);
    expect(isSea(34.9, 136.75)).toBe(true);
  });

  it('has the ferry between 宮 and 桑名 across the head of Ise Bay', () => {
    expect(TOKAIDO[FERRY_LEG].name).toBe('宮');
    expect(TOKAIDO[FERRY_LEG + 1].name).toBe('桑名');
    expect(isSea(35.085, 136.8)).toBe(true);
    expect(isSea(35.065, 136.72)).toBe(true);
  });

  it('names the water inside the water', () => {
    for (const label of SEA_LABELS) expect(isSea(label.at[0], label.at[1]), label.text).toBe(true);
  });

  it('keeps every shape on the paper', () => {
    // The sea runs off the paper on purpose, so it fills to the edges.
    for (const p of seaPoints()) {
      expect(p.x).toBeGreaterThan(-200);
      expect(p.x).toBeLessThan(PAPER.width + 200);
      expect(p.y).toBeLessThan(PAPER.height + 200);
    }
    const shapes = [...LAKES.map((l) => l.shore.map(([a, o]) => project(a, o))), ...RIVERS.map((r) => r.course.map(([a, o]) => project(a, o)))];
    for (const shape of shapes) {
      for (const p of shape) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(PAPER.width);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(PAPER.height);
      }
    }
    for (const m of [...MOUNTAINS, { at: FUJI }]) {
      const p = project(m.at[0], m.at[1]);
      expect(p.x).toBeGreaterThan(40);
      expect(p.x).toBeLessThan(PAPER.width - 40);
      expect(p.y).toBeGreaterThan(60);
    }
  });

  it('puts Fuji north of 原 and 吉原, and every mountain on land', () => {
    expect(FUJI[0]).toBeGreaterThan(STATION_GEO[13][0]);
    expect(Math.abs(FUJI[1] - STATION_GEO[14][1])).toBeLessThan(0.2);
    for (const m of MOUNTAINS) expect(isSea(m.at[0], m.at[1]), m.name).toBe(false);
  });

  it('starts every river on land and ends it at water', () => {
    for (const river of RIVERS) {
      const [first] = river.course;
      expect(isSea(first[0], first[1]), `${river.name} source`).toBe(false);
    }
    const mouth = (name: string) => RIVERS.find((r) => r.name === name)!.course.at(-1)!;
    for (const name of ['oi', 'tenryu', 'fuji']) {
      const [lat, lon] = mouth(name);
      expect(isSea(lat - 0.05, lon), `${name} mouth`).toBe(true);
    }
  });

  it('smooths a path through its points', () => {
    expect(smoothPath([])).toBe('');
    const d = smoothPath([{ x: 0, y: 0 }, { x: 10, y: 5 }, { x: 20, y: 0 }]);
    expect(d.startsWith('M0.0,0.0')).toBe(true);
    expect((d.match(/C/g) ?? []).length).toBe(2);
    expect(smoothPath([{ x: 0, y: 0 }, { x: 10, y: 5 }, { x: 20, y: 0 }], true).endsWith('Z')).toBe(true);
  });
});
