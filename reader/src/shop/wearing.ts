import type { Season } from '@/utils/garden';

import { inSeason, itemById, type WearSlot } from './catalogue';
import type { ShopState } from './shopFile';

/**
 * What Tama and Yuki wear in the garden now (docs/pc-shop.md 3.1, 4.3). Pure: the worn items of `shop`, with a
 * preview over them, and seasonal wear (the belly warmer) shown only in its season: out of season the figure is drawn
 * the normal way, the item stays worn.
 */
export type Wearing = Partial<Record<WearSlot, string>>;

export function wearing(worn: ShopState['worn'], season: Season, trying: { id: string } | null = null): Wearing {
  const result: Wearing = {};
  for (const [slot, id] of Object.entries(worn) as [WearSlot, string][]) {
    const item = itemById(id);
    // An id this build doesn't know is kept in the file but never drawn.
    if (item?.wear === slot && inSeason(item, season)) result[slot] = id;
  }
  // A preview is shown in its own season: the learner is looking at it now.
  const item = trying ? itemById(trying.id) : undefined;
  if (item?.wear) result[item.wear] = item.id;
  return result;
}

/** The poses a wear preview can be shown in; 'road' is the walking pose on the road, where the straw hat is worn. */
export type PreviewPose = 'sit' | 'curled' | 'walk' | 'road';
export const PREVIEW_POSES: readonly { id: PreviewPose; label: string }[] = [
  { id: 'sit', label: 'Sitting' },
  { id: 'curled', label: 'Curled' },
  { id: 'walk', label: 'Walking' },
  { id: 'road', label: 'On the road' },
];
