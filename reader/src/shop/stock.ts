import { placeAt, TOTAL_LEGS } from '@/utils/roads';
import { stationLabel } from '@/utils/journey';

import { CATALOGUE, type ShopItem } from './catalogue';

/**
 * What the stall has (docs/pc-shop.md 6): stock follows the journey. An item arrives the day Tama reaches its
 * station (`leg` = legs walked, `legsWalked(studyDaysBefore)`; one road, so a leg is a station) and never leaves.
 */

export function inStall(leg: number, catalogue: readonly ShopItem[] = CATALOGUE): ShopItem[] {
  return catalogue.filter((item) => item.station <= leg);
}

export interface Arriving {
  item: ShopItem;
  /** "知立 (Chiryū)": where Tama picks it up. */
  from: string;
  station: number;
  legsAway: number;
}

/** Stock not yet in the stall, nearest first: shown faint, never priced or buyable early. */
export function arriving(leg: number, catalogue: readonly ShopItem[] = CATALOGUE): Arriving[] {
  return catalogue
    .filter((item) => item.station > leg)
    .map((item) => ({
      item,
      from: stationLabel(placeAt(Math.min(item.station, TOTAL_LEGS)).station),
      station: item.station,
      legsAway: item.station - leg,
    }))
    .sort((a, b) => a.station - b.station || a.item.price - b.item.price);
}

/** Stock that arrived since the shop was last opened (`seenStockStation`): drives the 新入荷 tag. Station 0 is never new. */
export function newStock(seenStockStation: number, leg: number, catalogue: readonly ShopItem[] = CATALOGUE): ShopItem[] {
  return catalogue.filter((item) => item.station > seenStockStation && item.station <= leg);
}
