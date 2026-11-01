import { describe, expect, it } from 'vitest';

import { GIFTS } from '@/utils/garden';
import { TOTAL_LEGS } from '@/utils/roads';

import { CATALOGUE, fitsSlot, inSeason, itemById, itemsOfTab, slotKindOf, STATIC_SLOTS, TABS } from '../catalogue';

describe('the catalogue', () => {
  it('has unique ids and positive prices', () => {
    const ids = CATALOGUE.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(CATALOGUE.every((item) => Number.isInteger(item.price) && item.price > 0)).toBe(true);
  });

  it('puts every station within the road', () => {
    expect(CATALOGUE.every((item) => item.station >= 0 && item.station <= TOTAL_LEGS)).toBe(true);
  });

  it('never sells a journey gift: no item is named like one', () => {
    const taken = new Set(GIFTS.flatMap((gift) => [gift.name, gift.english].map((name) => name.toLowerCase())));
    for (const item of CATALOGUE) {
      expect(taken.has(item.name.toLowerCase())).toBe(false);
      expect(taken.has(item.english.toLowerCase())).toBe(false);
    }
  });

  it('prices the dearest item at about three months of 60 文 a day', () => {
    const dearest = Math.max(...CATALOGUE.map((item) => item.price));
    expect(dearest).toBeGreaterThanOrEqual(4000);
    expect(dearest).toBeLessThanOrEqual(6000);
    expect(itemById('taikobashi')?.price).toBe(dearest);
  });

  it('keeps UI copy plain: no exclamation marks, no sales words', () => {
    for (const item of CATALOGUE) {
      expect(`${item.name}${item.english}${item.story}`).not.toMatch(/!|buy now|sale|limited/i);
    }
  });

  it('gives every item a way to be used: a slot kind, a wear slot or a choice', () => {
    for (const item of CATALOGUE) {
      const usable = item.fits?.length || item.wear || ['theme', 'cursor', 'paper', 'prints', 'sound'].includes(item.kind);
      expect(Boolean(usable), item.id).toBe(true);
    }
    expect(CATALOGUE.filter((item) => item.needs === 'yuki').every((item) => item.wear === 'yukiNeck')).toBe(true);
  });

  it('shows every item on exactly one tab', () => {
    const shown = TABS.flatMap((tab) => itemsOfTab(tab.id).map((item) => item.id));
    expect(shown.sort()).toEqual(CATALOGUE.map((item) => item.id).sort());
  });
});

describe('slots and seasons', () => {
  it('knows the garden’s slots, including a plot’s corner', () => {
    expect(slotKindOf('pond.koi-2')).toBe('koi');
    expect(slotKindOf('bed.N5.corner')).toBe('corner');
    expect(slotKindOf('nowhere')).toBeNull();
    expect(new Set(STATIC_SLOTS.map((s) => s.id)).size).toBe(STATIC_SLOTS.length);
  });

  it('lets an item stand only where it fits', () => {
    const stone = itemById('moss-stone')!;
    expect(fitsSlot(stone, 'path.side-1')).toBe(true);
    expect(fitsSlot(stone, 'bed.N4.corner')).toBe(true);
    expect(fitsSlot(stone, 'pond.shore')).toBe(false);
    expect(fitsSlot(stone, 'nowhere')).toBe(false);
  });

  it('shows seasonal items only in season, the others always', () => {
    const irises = itemById('irises')!;
    expect(inSeason(irises, 'spring')).toBe(true);
    expect(inSeason(irises, 'summer')).toBe(true);
    expect(inSeason(irises, 'winter')).toBe(false);
    expect(inSeason(itemById('moss-stone')!, 'winter')).toBe(true);
  });
});
