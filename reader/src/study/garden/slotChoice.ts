import { fitsSlot, type ShopItem } from '../../shop/catalogue';
import type { SlotPos } from './layout';

/** The slots an item fits, in the garden's order. */
export function fittingSlots(item: ShopItem, slots: readonly SlotPos[]): SlotPos[] {
  return slots.filter((slot) => fitsSlot(item, slot.id));
}

/**
 * Where a preview shows an item (docs/pc-shop.md 3): the slot it is placed in already, else the first empty slot that
 * fits, else the first that fits (the preview shows the swap). Null when nothing fits.
 */
export function previewSlot(item: ShopItem, slots: readonly SlotPos[], placements: Readonly<Record<string, string>>): SlotPos | null {
  const fits = fittingSlots(item, slots);
  return fits.find((slot) => placements[slot.id] === item.id) ?? fits.find((slot) => !placements[slot.id]) ?? fits[0] ?? null;
}

/** The slots of `koi` kind that hold a bought koi, in slot order: what the pond swims with besides the earned koi. */
export function shopKoi(placements: Readonly<Record<string, string>>): string[] {
  return Object.keys(placements)
    .filter((slot) => slot.startsWith('pond.koi-'))
    .sort()
    .map((slot) => placements[slot]);
}
