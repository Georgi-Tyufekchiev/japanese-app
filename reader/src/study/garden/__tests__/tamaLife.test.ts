import { describe, expect, it } from 'vitest';

import type { Plant } from '@/utils/garden';
import type { CatState } from '@/utils/journey';
import { placeAt } from '@/utils/roads';

import { gardenEnd, scrollLayout } from '../layout';
import { BASKET, gateSpot, hash, isNight, lastWatered, slotAt, stoneSpots, tamaSpot } from '../tamaLife';

const plant = (kanjiId: number, lastReview: string | null): Plant => ({
  kanjiId,
  literal: String.fromCodePoint(kanjiId),
  jlpt: 5,
  box: 2,
  thirsty: false,
  tricky: false,
  lastReview,
});

const place = placeAt(3);
const home: CatState = { kind: 'home', place };
const layout = scrollLayout([plant(0x4e00, '2026-10-01T09:00:00Z'), plant(0x4e8c, '2026-10-02T09:00:00Z'), plant(0x4e09, null)]);

describe('tamaSpot', () => {
  it('is null while Tama is away', () => {
    expect(tamaSpot({ kind: 'away', next: placeAt(4) }, layout, '2026-10-29', 40)).toBeNull();
  });

  it('waits at the gate when ready, with the postcard only when back', () => {
    const ready = tamaSpot({ kind: 'ready', next: placeAt(4) }, layout, '2026-10-29', 40)!;
    const back = tamaSpot({ kind: 'back', place }, layout, '2026-10-29', 40)!;
    expect(ready).toMatchObject({ act: 'gate', ...gateSpot(layout), postcard: false, inBasket: false });
    expect(back).toMatchObject({ act: 'gate', postcard: true });
  });

  it('sleeps in the basket at night', () => {
    for (const slot of [0, 17, 66, 71]) {
      expect(isNight(slot)).toBe(true);
      expect(tamaSpot(home, layout, '2026-10-29', slot)).toMatchObject({ act: 'basket', inBasket: true, x: BASKET.x });
    }
    expect(isNight(18)).toBe(false);
    expect(isNight(65)).toBe(false);
  });

  it('is the same for the same date and slot, and varies across a day', () => {
    expect(tamaSpot(home, layout, '2026-10-29', 40)).toEqual(tamaSpot(home, layout, '2026-10-29', 40));
    const acts = new Set<string>();
    for (let slot = 18; slot < 66; slot++) acts.add(tamaSpot(home, layout, '2026-10-29', slot)!.act);
    expect(acts.size).toBeGreaterThanOrEqual(4);
  });

  it('never sits by a plant before anything was watered', () => {
    const bare = scrollLayout([plant(0x4e00, null)]);
    for (let slot = 18; slot < 66; slot++) expect(tamaSpot(home, bare, '2026-10-29', slot)!.act).not.toBe('plant');
  });

  it('sleeps in the basket when the garden is dark, and keeps dry in the rain', () => {
    for (let slot = 18; slot < 66; slot += 3) {
      expect(tamaSpot(home, layout, '2026-10-29', slot, { night: true })).toMatchObject({ act: 'basket' });
      const dry = tamaSpot(home, layout, '2026-10-29', slot, { rain: true })!;
      expect(['basket', 'sun']).toContain(dry.act);
    }
  });

  it('stays inside the scene', () => {
    for (let slot = 0; slot < 72; slot++) {
      const spot = tamaSpot(home, layout, '2026-11-01', slot)!;
      expect(spot.x).toBeGreaterThanOrEqual(0);
      expect(spot.x).toBeLessThanOrEqual(layout.width);
    }
  });
});

describe('helpers', () => {
  it('finds the plant watered last', () => {
    expect(lastWatered(layout)?.plant.kanjiId).toBe(0x4e8c);
    expect(lastWatered(scrollLayout([]))).toBeNull();
  });

  it('puts a stone every 62 units while the scene lasts', () => {
    const stones = stoneSpots(gardenEnd(layout));
    expect(stones[1].x - stones[0].x).toBe(62);
    expect(stones[stones.length - 1].x).toBeLessThanOrEqual(layout.width - 150);
  });

  it('hashes stably and slots by 20 minutes', () => {
    expect(hash('a')).toBe(hash('a'));
    expect(hash('a')).not.toBe(hash('b'));
    expect(slotAt(new Date(2026, 9, 29, 13, 41))).toBe(41);
  });
});
