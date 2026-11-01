import { describe, expect, it } from 'vitest';

import { itemById } from '../../../shop/catalogue';
import { scrollLayout, slotPositions } from '../layout';
import { fittingSlots, previewSlot, shopKoi } from '../slotChoice';

const slots = slotPositions(scrollLayout([]));
const item = (id: string) => itemById(id)!;

describe('where an item can stand', () => {
  it('lists only the slots of the kinds an item fits', () => {
    expect(fittingSlots(item('moss-stone'), slots).map((s) => s.kind)).toEqual(expect.arrayContaining(['step', 'corner', 'path']));
    expect(fittingSlots(item('moss-stone'), slots).some((s) => s.kind === 'koi')).toBe(false);
    expect(fittingSlots(item('taikobashi'), slots).map((s) => s.id)).toEqual(['pond.bridge']);
    expect(fittingSlots(item('theme-ai'), slots)).toEqual([]);
  });

  it('previews in the slot it is in, else the first empty one, else the first (a swap)', () => {
    const stone = item('moss-stone');
    const first = fittingSlots(stone, slots)[0];
    expect(previewSlot(stone, slots, {})?.id).toBe(first.id);
    expect(previewSlot(stone, slots, { [first.id]: 'oki-doro' })?.id).not.toBe(first.id);
    expect(previewSlot(stone, slots, { 'path.side-2': 'moss-stone' })?.id).toBe('path.side-2');
    const all = Object.fromEntries(fittingSlots(stone, slots).map((s) => [s.id, 'oki-doro']));
    expect(previewSlot(stone, slots, all)?.id).toBe(first.id);
    expect(previewSlot(item('tama-bell'), slots, {})).toBeNull();
  });

  it('lists the bought koi by slot', () => {
    expect(shopKoi({ 'pond.koi-2': 'koi-tancho', 'pond.koi-1': 'koi-ogon', 'path.side-1': 'moss-stone' })).toEqual(['koi-ogon', 'koi-tancho']);
    expect(shopKoi({})).toEqual([]);
  });
});
