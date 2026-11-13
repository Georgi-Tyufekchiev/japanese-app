import type { CatState } from '@/utils/journey';
import { TOTAL_LEGS } from '@/utils/roads';

import { pointAt, STATION_POINTS, type Point } from './route';

/**
 * What sits on the route (docs/journey.md): each hanko's tilt and ink, and where Tama is.
 * Pure; derived from the journey alone, nothing stored.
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
