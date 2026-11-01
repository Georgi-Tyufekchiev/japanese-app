import { describe, expect, it } from 'vitest';

import type { Plant } from '@/utils/garden';

import { slotKindOf, STATIC_SLOTS } from '../../../shop/catalogue';

import {
  SCENE_H,
  PATH_BAND,
  centerOn,
  clampCamera,
  plantsInView,
  scaleFor,
  scrollLayout,
  slotPositions,
  stallPosition,
  gardenEnd,
  milestonePosition,
  stepZoom,
  zoneAt,
  zoomAround,
} from '../layout';

const plant = (kanjiId: number, jlpt: number | null, box: 1 | 2 | 3 | 4 | 5 = 2, thirsty = false): Plant => ({
  kanjiId,
  literal: String.fromCodePoint(kanjiId),
  jlpt,
  box,
  thirsty,
  tricky: false,
  lastReview: null,
});

const many = (n: number, jlpt: number) => Array.from({ length: n }, (_, i) => plant(0x4e00 + i, jlpt));

describe('scrollLayout', () => {
  it('lays out veranda, beds, pond, hill and gate left to right without overlap', () => {
    const layout = scrollLayout([...many(12, 5), ...many(8, 4).map((p) => ({ ...p, kanjiId: p.kanjiId + 500 }))]);
    expect(layout.zones.map((z) => z.kind)).toEqual(['veranda', 'bed', 'bed', 'pond', 'hill', 'gate']);
    for (let i = 1; i < layout.zones.length; i++) {
      expect(layout.zones[i].x).toBeGreaterThanOrEqual(layout.zones[i - 1].x + layout.zones[i - 1].width);
    }
    const last = layout.zones[layout.zones.length - 1];
    expect(layout.width).toBe(last.x + last.width);
  });

  it('gives an empty garden one empty bed', () => {
    const layout = scrollLayout([]);
    expect(layout.zones.filter((z) => z.kind === 'bed')).toHaveLength(1);
    expect(layout.plants).toHaveLength(0);
  });

  it('keeps every plant inside its own plot, sorted by x', () => {
    const layout = scrollLayout([...many(30, 5), ...many(9, 3).map((p) => ({ ...p, kanjiId: p.kanjiId + 900 }))]);
    expect(layout.plants).toHaveLength(39);
    const zones = new Map(layout.zones.map((z) => [z.id, z]));
    for (const p of layout.plants) {
      const zone = zones.get(p.zone)!;
      expect(p.x).toBeGreaterThanOrEqual(zone.x);
      expect(p.x).toBeLessThanOrEqual(zone.x + zone.width);
    }
    const xs = layout.plants.map((p) => p.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });

  it('only adds at the end: a new kanji never moves the others', () => {
    const before = scrollLayout(many(10, 5));
    const after = scrollLayout([...many(10, 5), plant(0x9000, 5)]);
    for (const p of before.plants) {
      const same = after.plants.find((q) => q.plant.kanjiId === p.plant.kanjiId)!;
      expect([same.x, same.y]).toEqual([p.x, p.y]);
    }
  });

  it('leaves graduated kanji to the tree and thirsty mastered ones in the bed', () => {
    const layout = scrollLayout([plant(1, 5, 5), plant(2, 5, 5, true), plant(3, 5, 2)]);
    expect(layout.plants.map((p) => p.plant.kanjiId)).toEqual([2, 3]);
  });

  it('counts plants and thirsty ones per bed for the zone bar', () => {
    const layout = scrollLayout([plant(1, 5, 2, true), plant(2, 5), plant(3, 4)]);
    const n5 = layout.zones.find((z) => z.bed === 5)!;
    expect([n5.plants, n5.thirsty, n5.label]).toEqual([2, 1, '畑 N5 · 2']);
  });
});

describe('camera', () => {
  it('fits the scene in overview and never zooms past the zone level', () => {
    expect(scaleFor('zone', 1600, 600, 1200)).toBe(1);
    expect(scaleFor('close', 1600, 600, 1200)).toBe(2);
    expect(scaleFor('overview', 1600, 600, 4000)).toBeCloseTo(0.4);
    expect(scaleFor('overview', 1600, 600, 900)).toBe(1);
    expect(SCENE_H).toBe(600);
  });

  it('steps zoom levels and stops at the ends', () => {
    expect(stepZoom('overview', 1)).toBe('zone');
    expect(stepZoom('close', 1)).toBe('close');
    expect(stepZoom('overview', -1)).toBe('overview');
  });

  it('keeps the camera inside the scene', () => {
    expect(clampCamera(-50, 3000, 1000)).toBe(0);
    expect(clampCamera(2500, 3000, 1000)).toBe(2000);
    expect(clampCamera(100, 800, 1000)).toBe(0);
    expect(centerOn(1500, 3000, 1000)).toBe(1000);
    expect(centerOn(10, 3000, 1000)).toBe(0);
  });

  it('keeps the point under the pointer still when zooming', () => {
    // Pointer at the middle of a 2000-wide view; zooming in to 1000 wide keeps art x 1000+cam under it.
    const cam = zoomAround(0, 2000, 1000, 0.5, 6000);
    expect(cam + 1000 * 0.5).toBe(1000);
  });
});

describe('plantsInView', () => {
  it('finds the plants in a range, and none outside it', () => {
    const { plants } = scrollLayout(many(60, 5));
    const first = plants[0].x;
    const inView = plantsInView(plants, first, first + 100);
    expect(inView.length).toBeGreaterThan(0);
    expect(inView.every((p) => p.x >= first && p.x <= first + 100)).toBe(true);
    expect(plantsInView(plants, -500, -100)).toEqual([]);
    expect(plantsInView(plants, 0, 1e9)).toHaveLength(60);
  });
});

describe('zoneAt', () => {
  it('names the zone under an x, the gate past the end', () => {
    const { zones, width } = scrollLayout(many(4, 5));
    expect(zoneAt(zones, 10).kind).toBe('veranda');
    expect(zoneAt(zones, width + 500).kind).toBe('gate');
  });
});

describe('slotPositions (the shop’s slots, docs/pc-shop.md 3.2)', () => {
  const layouts = [scrollLayout([]), scrollLayout(many(12, 5)), scrollLayout([...many(30, 5), ...many(9, 3).map((p) => ({ ...p, kanjiId: p.kanjiId + 900 }))])];

  it('gives every fixed slot a place, and a corner slot to each bed', () => {
    for (const layout of layouts) {
      const slots = slotPositions(layout);
      for (const fixed of STATIC_SLOTS) expect(slots.map((s) => s.id), fixed.id).toContain(fixed.id);
      expect(slots.filter((s) => s.kind === 'corner')).toHaveLength(layout.zones.filter((z) => z.kind === 'bed').length);
      expect(new Set(slots.map((s) => s.id)).size).toBe(slots.length);
    }
  });

  it('keeps every slot inside the scene and its zone kind, and its kind matches its id', () => {
    for (const layout of layouts) {
      for (const slot of slotPositions(layout)) {
        expect(slot.x, slot.id).toBeGreaterThan(0);
        expect(slot.x, slot.id).toBeLessThan(layout.width);
        expect(slotKindOf(slot.id), slot.id).toBe(slot.kind);
        const zone = layout.zones.find((z) => z.id === slot.zone)!;
        // Path slots belong to the last bed but stand under it; everything else is inside its own zone.
        if (!slot.id.startsWith('path.')) {
          expect(slot.x, slot.id).toBeGreaterThanOrEqual(zone.x);
          expect(slot.x, slot.id).toBeLessThanOrEqual(zone.x + zone.width);
        }
      }
    }
  });

  it('puts no slot over the stepping stones, and every foot on the ground', () => {
    for (const layout of layouts) {
      const stonesEnd = gardenEnd(layout) - 150;
      for (const slot of slotPositions(layout)) {
        const overStones = slot.y > PATH_BAND[0] && slot.y < PATH_BAND[1] && slot.x > 352 && slot.x < stonesEnd;
        expect(overStones, slot.id).toBe(false);
        expect(slot.y, slot.id).toBeLessThanOrEqual(600);
      }
    }
  });

  it('moves a bed’s corner slot with its plot as the plot widens, and never moves the others’ meaning', () => {
    const narrow = slotPositions(scrollLayout(many(4, 5))).find((s) => s.id === 'bed.5.corner')!;
    const wide = slotPositions(scrollLayout(many(40, 5))).find((s) => s.id === 'bed.5.corner')!;
    expect(wide.x).toBeGreaterThan(narrow.x);
    // The path slots stay between the last bed and the pond.
    for (const layout of layouts) {
      const pond = layout.zones.find((z) => z.kind === 'pond')!;
      const path = slotPositions(layout).filter((s) => s.kind === 'path');
      expect(path).toHaveLength(3);
      expect(path.every((s) => s.x < pond.x)).toBe(true);
    }
  });

  it('puts the stall in the square past the gate, inside the gate zone', () => {
    for (const layout of layouts) {
      const gate = layout.zones[layout.zones.length - 1];
      const stall = stallPosition(layout)!;
      expect(stall.x - stall.width / 2).toBeGreaterThan(gate.x + 120);
      expect(stall.x + stall.width / 2).toBeLessThanOrEqual(gate.x + gate.width);
    }
  });
});

describe('the scroll ends at the gate', () => {
  it('is as wide as the garden, with no road after the gate', () => {
    const layout = scrollLayout([]);
    const gate = layout.zones[layout.zones.length - 1];
    expect(layout.width).toBe(gate.x + gate.width);
    expect(layout).not.toHaveProperty('road');
    expect(layout).not.toHaveProperty('sceneWidth');
  });
});

describe('the milestone (道標)', () => {
  it('stands in the gate square past the stall, clear of every slot', () => {
    const layout = scrollLayout([]);
    const gate = layout.zones[layout.zones.length - 1];
    const stall = stallPosition(layout)!;
    const mark = milestonePosition(layout)!;
    expect(mark.x - mark.width / 2).toBeGreaterThan(stall.x + stall.width / 2);
    expect(mark.x + mark.width / 2).toBeLessThanOrEqual(gate.x + gate.width);
    for (const slot of slotPositions(layout)) expect(Math.abs(slot.x - mark.x), slot.id).toBeGreaterThan(mark.width);
  });
});
