/**
 * The roads Tama walks (docs/garden.md 4.5), one after another: one leg (station to station) per study day. The
 * Tōkaidō is the first; a road added here (its stations, prints and gifts) simply continues the journey where the
 * last one ended. Pure, shared with Onigi Reader.
 */
import { TOKAIDO, type Station } from './tokaido';

export type RoadId = 'tokaido';

export interface Road {
  id: RoadId;
  name: string;
  english: string;
  /** The print series its postcards come from. */
  series: string;
  /** Station 0 is where the road starts (the previous road's end, for the roads after the first). */
  stations: Station[];
}

export const ROADS: Road[] = [
  {
    id: 'tokaido',
    name: '東海道',
    english: 'Tōkaidō',
    series: 'Utagawa Hiroshige, The Fifty-three Stations of the Tōkaidō (Hōeidō, 1833–34)',
    stations: TOKAIDO,
  },
];

export function roadById(id: RoadId): Road {
  const road = ROADS.find((r) => r.id === id);
  if (!road) throw new Error(`Unknown road ${id}`);
  return road;
}

/** Legs before each road starts, and the legs of all the roads together. */
const ROAD_STARTS: number[] = [];
let legs = 0;
for (const road of ROADS) {
  ROAD_STARTS.push(legs);
  legs += road.stations.length - 1;
}
export const TOTAL_LEGS = legs;

/** Where Tama is: a road and a station on it, and the legs walked to get there. */
export interface Place {
  road: Road;
  station: Station;
  leg: number;
}

/**
 * The place after `leg` legs (clamped to the journey). The end of a road is that road's last station, not the next
 * road's station 0: the next road begins with its station 1.
 */
export function placeAt(leg: number): Place {
  const clamped = Math.max(0, Math.min(Math.floor(leg), TOTAL_LEGS));
  for (let i = ROADS.length - 1; i >= 0; i -= 1) {
    if (clamped > ROAD_STARTS[i] || i === 0) {
      return { road: ROADS[i], station: ROADS[i].stations[clamped - ROAD_STARTS[i]], leg: clamped };
    }
  }
  return { road: ROADS[0], station: ROADS[0].stations[0], leg: 0 };
}

/** The leg at which Tama reaches a road's station. */
export function legOf(road: RoadId, station: number): number {
  return ROAD_STARTS[ROADS.findIndex((r) => r.id === road)] + station;
}

/** Every place reached after `leg` legs, in order: each station once (a road's station 0 is the previous road's end). */
export function placesReached(leg: number): Place[] {
  const reached = Math.max(0, Math.min(leg, TOTAL_LEGS));
  return Array.from({ length: reached + 1 }, (_, i) => placeAt(i));
}
