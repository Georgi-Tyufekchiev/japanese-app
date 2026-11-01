import type { CatState } from '@/utils/journey';

import { gardenEnd, type PlacedPlant, type ScrollLayout } from './layout';

/**
 * Where Tama is, and what Tama is doing (docs/pc-garden.md 4.1). Pure and deterministic: the date and the time slot
 * choose the activity, so it looks planned and the same on every visit in that slot.
 */
export type TamaAct = 'basket' | 'sun' | 'stroll' | 'pond' | 'plant' | 'gate';

export interface TamaSpot {
  act: TamaAct;
  x: number;
  y: number;
  /** 1: looking right; -1: left. */
  facing: 1 | -1;
  pose: 'curled' | 'sit';
  /** Drawn inside the veranda's basket rather than free in the garden. */
  inBasket: boolean;
  /** Back from a trip: waiting at the gate with the postcard. */
  postcard: boolean;
}

/** Where the veranda's basket cushion is (art units, the veranda starts at x = 0). */
export const BASKET = { x: 200, y: 350 } as const;
/** A sunny patch of deck in front of the doorway. */
export const SUN = { x: 112, y: 384 } as const;
export const SLOT_MINUTES = 20;

/** Stable 32-bit hash of a string (FNV-1a). */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** The 20-minute slot of the day (0-71) for a clock time. */
export function slotAt(date: Date): number {
  return Math.floor((date.getHours() * 60 + date.getMinutes()) / SLOT_MINUTES);
}

/** Tama sleeps in the basket from 22:00 to 06:00. */
export function isNight(slot: number): boolean {
  const hour = Math.floor((slot * SLOT_MINUTES) / 60);
  return hour < 6 || hour >= 22;
}

/** The stepping stones, as `GroundDetail` draws them (art units), standing on top of each. */
export function stoneSpots(sceneWidth: number): { x: number; y: number }[] {
  const spots: { x: number; y: number }[] = [];
  for (let i = 0; 352 + i * 62 <= sceneWidth - 150; i++) spots.push({ x: 352 + i * 62, y: 556 + (i % 2 ? -5 : 5) });
  return spots;
}

/** Tama waits here: in the gateway, on the road. */
export function gateSpot(layout: ScrollLayout): { x: number; y: number } {
  const gate = layout.zones[layout.zones.length - 1];
  return { x: gate.x + 150, y: 570 };
}

/** Where Yuki lives while Tama is away or in the basket: on the hill, by the tree to come. */
export function hillSpot(layout: ScrollLayout): { x: number; y: number } {
  const hill = layout.zones.find((z) => z.kind === 'hill');
  return { x: (hill?.x ?? 0) + 205, y: 548 };
}

/** The plant watered most recently (by its last review), or null while nothing has been. */
export function lastWatered(layout: ScrollLayout): PlacedPlant | null {
  let best: PlacedPlant | null = null;
  for (const placed of layout.plants) {
    const at = placed.plant.lastReview;
    if (at && (!best || at > best.plant.lastReview!)) best = placed;
  }
  return best;
}

const WANDER: TamaAct[] = ['basket', 'basket', 'sun', 'sun', 'stroll', 'stroll', 'pond', 'plant'];

/** Null while Tama is away: no Tama in the garden, a folded note in the basket and the gate stands open. */
export function tamaSpot(
  cat: CatState,
  layout: ScrollLayout,
  date: string,
  slot: number,
  /** Night by the garden's own light (dark mode too), and rain: Tama stays dry under the eaves. */
  mood: { night?: boolean; rain?: boolean } = {},
): TamaSpot | null {
  if (cat.kind === 'away') return null;
  if (cat.kind === 'back' || cat.kind === 'ready') {
    const { x, y } = gateSpot(layout);
    return { act: 'gate', x, y, facing: 1, pose: 'sit', inBasket: false, postcard: cat.kind === 'back' };
  }
  const h = hash(`${date}#${slot}`);
  let act = isNight(slot) || mood.night ? 'basket' : WANDER[h % WANDER.length];
  if (mood.rain && (act === 'stroll' || act === 'pond' || act === 'plant')) act = 'sun';
  const watered = lastWatered(layout);
  const stones = stoneSpots(gardenEnd(layout));
  if (act === 'plant' && !watered) act = 'stroll';
  if (act === 'stroll' && stones.length === 0) act = 'sun';
  const spot = (x: number, y: number, facing: 1 | -1, pose: TamaSpot['pose']): TamaSpot => ({
    act,
    x,
    y,
    facing,
    pose,
    inBasket: false,
    postcard: false,
  });
  switch (act) {
    case 'basket':
      return { ...spot(BASKET.x, BASKET.y, 1, 'curled'), inBasket: true };
    case 'sun':
      return spot(SUN.x, SUN.y, 1, 'curled');
    case 'stroll': {
      const stone = stones[(h >>> 3) % stones.length];
      return spot(stone.x, stone.y - 3, h & 1 ? 1 : -1, 'sit');
    }
    case 'pond': {
      const pond = layout.zones.find((z) => z.kind === 'pond');
      return spot((pond?.x ?? 0) + 278, 466, -1, 'sit');
    }
    default:
      return spot(watered!.x + 26 * watered!.scale, watered!.y + 4, -1, 'sit');
  }
}
