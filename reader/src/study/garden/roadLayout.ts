import { TOTAL_LEGS } from '@/utils/roads';

/**
 * The Tōkaidō beyond the gate (docs/pc-garden.md 4.2): one continuous road, a station every `STATION_GAP` units, in
 * the scroll's coordinates. Station numbers are the journey's legs (utils/roads.ts): 0 is 日本橋, 54 is 京都. Pure.
 */
export const STATION_GAP = 270;
export const ROAD_LEAD = 220;
export const ROAD_TAIL = 420;
/** The road's middle line. */
export const ROAD_Y = 574;
/** The stations that have the sea beside them, and the ones Fuji stands behind (docs/pc-garden.md 4.2). */
export const COAST = { from: 2, to: 30 };
export const FUJI = { from: 10, to: 20 };

export interface RoadSpan {
  x: number;
  width: number;
}

export const roadWidth = () => ROAD_LEAD + TOTAL_LEGS * STATION_GAP + ROAD_TAIL;

export const stationX = (road: RoadSpan, station: number) => road.x + ROAD_LEAD + station * STATION_GAP;

/** The road wanders a little. */
export const roadY = (x: number) => ROAD_Y + 9 * Math.sin(x / 330) + 4 * Math.sin(x / 97);

/** The stations whose post or print is inside x0..x1 (with some margin for their buildings). */
export function stationsInView(road: RoadSpan, x0: number, x1: number): number[] {
  const first = Math.max(0, Math.ceil((x0 - 160 - road.x - ROAD_LEAD) / STATION_GAP));
  const last = Math.min(TOTAL_LEGS, Math.floor((x1 + 160 - road.x - ROAD_LEAD) / STATION_GAP));
  const out: number[] = [];
  for (let i = first; i <= last; i++) out.push(i);
  return out;
}

/**
 * Where Tama is on the road while away: between the station last reached (`legs`) and the next, further along as the day
 * goes (0 at midnight, 1 at the next midnight). Home or resting, Tama is at station `legs` (a pawprint marks it).
 */
export function tamaRoadX(road: RoadSpan, legs: number, away: boolean, dayFraction: number): number {
  const at = stationX(road, Math.min(legs, TOTAL_LEGS));
  if (!away || legs >= TOTAL_LEGS) return at;
  return at + STATION_GAP * Math.min(1, Math.max(0, dayFraction)) * 0.92;
}

/** The leg a study day set Tama off on: the Nth study day (1-based) walked to station N. Null if it hasn't happened. */
export function reachedOn(studyDays: string[], station: number): string | null {
  return station >= 1 ? (studyDays[station - 1] ?? null) : null;
}
