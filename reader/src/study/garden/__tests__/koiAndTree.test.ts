import { describe, expect, it } from 'vitest';

import { MAX_KOI, POND_WATER, drawKoi, koiCount, koiWord, onWater, startKoi, stepKoi } from '../koi';
import { nearestLeaf, placeLeaves, treePoint } from '../treeHit';

describe('koi', () => {
  it('is one per hundred known words, up to twelve', () => {
    expect([0, 99, 100, 399, 400, 1199, 1200, 5000].map(koiCount)).toEqual([0, 0, 1, 3, 4, 11, 12, 12]);
    expect(MAX_KOI).toBe(12);
    expect(koiWord(3)).toBe(400);
  });

  it('starts in the water, the same every time', () => {
    for (let i = 0; i < MAX_KOI; i++) {
      const k = startKoi(i);
      expect(onWater(k.x, k.y)).toBe(true);
      expect(startKoi(i)).toEqual(k);
    }
  });

  it('keeps swimming inside the pond', () => {
    let s = 12345;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const fish = Array.from({ length: MAX_KOI }, (_, i) => startKoi(i));
    for (let t = 0; t < 4000; t++) fish.forEach((k) => stepKoi(k, 1 / 30, rand));
    for (const k of fish) {
      expect(onWater(k.x, k.y)).toBe(true);
      expect(Number.isFinite(k.x + k.y + k.heading)).toBe(true);
    }
    // They actually moved.
    expect(fish.some((k, i) => Math.hypot(k.x - startKoi(i).x, k.y - startKoi(i).y) > 20)).toBe(true);
  });

  it('sends the nearest koi to a click, and only them', () => {
    const fish = Array.from({ length: 6 }, (_, i) => startKoi(i));
    const spot = { x: POND_WATER.cx + 80, y: POND_WATER.cy };
    drawKoi(fish, spot.x, spot.y, 3);
    const drawn = fish.filter((k) => k.drawn > 0);
    expect(drawn).toHaveLength(3);
    const others = fish.filter((k) => k.drawn === 0);
    const far = Math.min(...others.map((k) => Math.hypot(k.x - spot.x, k.y - spot.y)));
    expect(far).toBeGreaterThanOrEqual(Math.max(...drawn.map((k) => Math.hypot(k.x - spot.x, k.y - spot.y))) - 1e-6);
    expect(drawn.every((k) => k.tx === spot.x && k.ty === spot.y)).toBe(true);
  });
});

describe('tree leaves', () => {
  const ids = [0x4e00, 0x4e8c, 0x4e09, 0x56db, 0x4e94];

  it('places one leaf per kanji, the same each time', () => {
    expect(placeLeaves(ids)).toHaveLength(5);
    expect(placeLeaves(ids)).toEqual(placeLeaves([...ids].reverse()));
  });

  it('finds the nearest leaf within the radius and none outside it', () => {
    const leaves = placeLeaves(ids);
    const target = leaves[2];
    expect(nearestLeaf(leaves, target.x + 1, target.y - 1, 8)?.leaf.kanjiId).toBe(target.leaf.kanjiId);
    expect(nearestLeaf(leaves, target.x + 400, target.y, 8)).toBeNull();
  });

  it('sets the trunk foot on the hill', () => {
    expect(treePoint(156, 292)).toEqual({ x: 170, y: 502 });
  });
});
