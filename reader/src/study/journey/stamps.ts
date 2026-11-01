import type { CatState } from '@/utils/journey';
import { TOTAL_LEGS } from '@/utils/roads';

import { CATALOGUE, type ShopItem } from '../../shop/catalogue';
import { pointAt, STATION_POINTS, type Point } from './route';

/**
 * What sits on the route (docs/pc-garden-journey.md 2, 5): each hanko's tilt and ink, where Tama is, and the 土産 tags
 * for stock arriving at a station. Pure; derived from the journey alone, nothing stored.
 */

function hash(n: number): number {
  let h = (n * 2654435761) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export interface StampLook {
  /** Degrees, -8..8: a seal is never pressed straight. */
  tilt: number;
  /** 0.8..0.95: how heavily the ink took. */
  ink: number;
  /** A little size variation, 0.94..1.06. */
  size: number;
}

/** A station's hanko always looks the same: seeded by its number. */
export function stampLook(station: number): StampLook {
  return { tilt: (hash(station * 3 + 1) - 0.5) * 16, ink: 0.8 + hash(station * 3 + 2) * 0.15, size: 0.94 + hash(station * 3 + 3) * 0.12 };
}

export interface TamaOnRoute {
  /** Where Tama is on the map. */
  at: Point;
  /** Walking along a leg (away) or sitting at a station. */
  pose: 'walk' | 'sit';
  /** With the postcard in the mouth: back, and not opened yet. */
  postcard: boolean;
  /** The station Tama is at or has just left. */
  station: number;
}

/**
 * Away: moving along the next leg through the day (0 at midnight, 1 at the next midnight, never quite arriving).
 * Home, ready, resting or back: sitting at the station the journey stands at; back: with the postcard.
 */
export function tamaOnRoute(cat: CatState, legs: number, dayFraction: number): TamaOnRoute {
  const station = Math.max(0, Math.min(legs, TOTAL_LEGS));
  if (cat.kind === 'away' && station < TOTAL_LEGS) {
    const t = Math.min(1, Math.max(0, dayFraction)) * 0.92;
    return { at: pointAt(station, t), pose: 'walk', postcard: false, station };
  }
  return { at: STATION_POINTS[station], pose: 'sit', postcard: cat.kind === 'back', station };
}

/**
 * How many things arrive at the stall at each station (the 土産 tags). Station 0 is the stall's opening stock, not an
 * arrival. Only what is built counts, and names stay in the shop's own "Arriving" list.
 */
export function stockByStation(built: (item: ShopItem) => boolean, catalogue: readonly ShopItem[] = CATALOGUE): Map<number, number> {
  const counts = new Map<number, number>();
  for (const item of catalogue) {
    if (item.station <= 0 || item.station > TOTAL_LEGS || !built(item)) continue;
    counts.set(item.station, (counts.get(item.station) ?? 0) + 1);
  }
  return counts;
}
