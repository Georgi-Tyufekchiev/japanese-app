import { TOKAIDO } from '@/utils/tokaido';

/**
 * The stamp book's pages (docs/pc-garden-journey.md 2): a two-page spread shows four stations, two to a page, in the order of
 * the road from 日本橋. Pure.
 */
export const PER_PAGE = 2;
export const PER_SPREAD = PER_PAGE * 2;
export const SPREADS = Math.ceil(TOKAIDO.length / PER_SPREAD);

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The spread a station is on. */
export const spreadOf = (station: number): number => clamp(Math.floor(station / PER_SPREAD), 0, SPREADS - 1);

/** The stations on a spread's left and right page (the last spread may be short). */
export function spreadStations(spread: number): { left: number[]; right: number[] } {
  const first = clamp(spread, 0, SPREADS - 1) * PER_SPREAD;
  const on = Array.from({ length: PER_SPREAD }, (_, i) => first + i).filter((s) => s < TOKAIDO.length);
  return { left: on.slice(0, PER_PAGE), right: on.slice(PER_PAGE) };
}

/** One page on from `spread`, or the same one at the book's covers. */
export const turn = (spread: number, direction: 1 | -1): number => clamp(spread + direction, 0, SPREADS - 1);

/** How many legs until `station` is reached; 0 once it is. */
export const legsToGo = (station: number, legs: number): number => Math.max(0, station - legs);
