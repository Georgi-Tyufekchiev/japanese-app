import { bedLabel, bedsFrom, isGraduated, type BedKey, type Plant } from '@/utils/garden';

import { STATIC_SLOTS, type SlotKind } from '../../shop/catalogue';

/**
 * The garden scroll's geometry (docs/pc-garden.md 2, 3.1). Everything is in "art units": the scene is 600 tall and
 * as wide as the garden needs, drawn from `docs/pc-garden-art/scene.dc.html`. Pure, so it is tested without a DOM.
 */
export const SCENE_H = 600;

/** Two rows of plants in a plot, the second a little lower, larger and shifted, as in the art. */
const ROW_Y = [440, 486] as const;
const ROW_SCALE = [0.92, 1] as const;
const ROW_SHIFT = [0, 22] as const;
export const PLANT_DX = 44;
const PLOT_PAD = 36;
const PLOT_GAP = 24;

const VERANDA_W = 340;
const POND_W = 300;
const HILL_W = 360;
/** The gate and the square in front of it (門前), then the stall's ground and the gate's side slot (docs/pc-shop.md 1, 3.2). */
/** The square in front of the gate (門前) beyond the stall: room for the milestone. Fences and stones stop short of it. */
export const SQUARE_W = 130;
const GATE_W = 330 + SQUARE_W;
/** An empty bed is still a raked plot, with room for a first row. */
const EMPTY_PLOT_COLS = 4;

export type ZoneKind = 'veranda' | 'bed' | 'pond' | 'hill' | 'gate';

export interface Zone {
  id: string;
  kind: ZoneKind;
  /** Zone-bar label: "縁側 Veranda", "畑 N5 · 12" … */
  label: string;
  x: number;
  width: number;
  /** For a bed: its JLPT level and how many plants stand in it. */
  bed?: BedKey;
  plants?: number;
  thirsty?: number;
}

export interface PlacedPlant {
  plant: Plant;
  x: number;
  y: number;
  scale: number;
  zone: string;
}

export interface ScrollLayout {
  /** The scroll's width, veranda to the end of the gate square: what the overview fits. */
  width: number;
  zones: Zone[];
  /** Sorted by x, so a view can find its plants by binary search. */
  plants: PlacedPlant[];
}

/** Zone widths for `cols` columns of plants. */
export function plotWidth(cols: number): number {
  return PLOT_PAD * 2 + Math.max(cols - 1, 0) * PLANT_DX + ROW_SHIFT[1];
}

/**
 * Veranda, a plot per JLPT bed (plants by kanji id, so a kanji keeps its place and new ones only add at the end),
 * the pond, the hill with the kanji tree, then the gate. Graduated kanji have left for the tree.
 */
/** Where the garden proper ends (fence posts and stepping stones stop here), before the milestone's square. */
export const gardenEnd = (layout: ScrollLayout) => layout.width - SQUARE_W;

export function scrollLayout(plants: Plant[], koi = 0): ScrollLayout {
  const zones: Zone[] = [{ id: 'veranda', kind: 'veranda', label: '縁側 Veranda', x: 0, width: VERANDA_W }];
  const placed: PlacedPlant[] = [];
  let x = VERANDA_W;

  const beds = bedsFrom(plants.filter((p) => !isGraduated(p)));
  if (beds.length === 0) {
    zones.push({ id: 'bed-5', kind: 'bed', label: '畑 N5 · 0', x, width: plotWidth(EMPTY_PLOT_COLS), bed: 5, plants: 0, thirsty: 0 });
    x += plotWidth(EMPTY_PLOT_COLS);
  }
  for (const bed of beds) {
    const inBed = [...bed.plants].sort((a, b) => a.kanjiId - b.kanjiId);
    const cols = Math.ceil(inBed.length / 2);
    const width = plotWidth(cols);
    const id = `bed-${bed.key}`;
    zones.push({ id, kind: 'bed', label: `畑 ${bedLabel(bed.key)} · ${inBed.length}`, x, width, bed: bed.key, plants: inBed.length, thirsty: bed.thirsty });
    inBed.forEach((plant, i) => {
      const row = i % 2;
      placed.push({
        plant,
        x: x + PLOT_PAD + Math.floor(i / 2) * PLANT_DX + ROW_SHIFT[row],
        y: ROW_Y[row],
        scale: ROW_SCALE[row],
        zone: id,
      });
    });
    x += width + PLOT_GAP;
  }

  zones.push({ id: 'pond', kind: 'pond', label: koi > 0 ? `池 Pond · ${koi} koi` : '池 Pond', x, width: POND_W });
  x += POND_W;
  zones.push({ id: 'hill', kind: 'hill', label: '丘 Kanji tree', x, width: HILL_W });
  x += HILL_W;
  zones.push({ id: 'gate', kind: 'gate', label: '門 Gate → 東海道', x, width: GATE_W });
  x += GATE_W;
  return { width: x, zones, plants: placed };
}

export type Zoom = 'overview' | 'zone' | 'close';
export const ZOOMS: Zoom[] = ['overview', 'zone', 'close'];

/** Screen pixels per art unit. Zone shows the whole height; close is twice that; overview fits the whole width. */
export function scaleFor(zoom: Zoom, viewW: number, viewH: number, sceneW: number): number {
  const zone = viewH / SCENE_H;
  if (zoom === 'zone') return zone;
  if (zoom === 'close') return zone * 2;
  return Math.min(zone, viewW / sceneW);
}

/** One notch of the wheel or a +/- key: a level in or out, stopping at the ends. */
export function stepZoom(zoom: Zoom, by: 1 | -1): Zoom {
  return ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(zoom) + by))];
}

/** The leftmost art x of a view, kept inside the scene (a scene narrower than the view sits at 0). */
export function clampCamera(x: number, sceneW: number, viewArtW: number): number {
  return Math.min(Math.max(x, 0), Math.max(0, sceneW - viewArtW));
}

export function centerOn(artX: number, sceneW: number, viewArtW: number): number {
  return clampCamera(artX - viewArtW / 2, sceneW, viewArtW);
}

/** After a zoom, keep the art point under the pointer where it was (`pointerFrac` 0..1 across the view). */
export function zoomAround(camX: number, oldArtW: number, newArtW: number, pointerFrac: number, sceneW: number): number {
  return clampCamera(camX + (oldArtW - newArtW) * pointerFrac, sceneW, newArtW);
}

/** The plants whose x is in [x0, x1], found by binary search over the x-sorted layout. */
export function plantsInView(plants: PlacedPlant[], x0: number, x1: number): PlacedPlant[] {
  let lo = 0;
  let hi = plants.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (plants[mid].x < x0) lo = mid + 1;
    else hi = mid;
  }
  let end = lo;
  while (end < plants.length && plants[end].x <= x1) end += 1;
  return plants.slice(lo, end);
}

/** The zone a key (1–9) jumps to, if there is one. */
export function zoneByNumber(zones: Zone[], n: number): Zone | undefined {
  return zones[n - 1];
}

/** Which zone holds an art x. */
export function zoneAt(zones: Zone[], artX: number): Zone {
  return zones.find((z) => artX >= z.x && artX < z.x + z.width) ?? zones[zones.length - 1];
}

/** A fixed place in the garden an owned item can stand in (docs/pc-shop.md 3.2): the item's ground point, in scene units. */
export interface SlotPos {
  id: string;
  kind: SlotKind;
  x: number;
  y: number;
  /** The zone it sits in, so it is culled with it. */
  zone: string;
  label: string;
}

/** The stepping stones along the front (GroundDetail) cover y 546–570; slots stand above them or past where they end. */
export const PATH_BAND: readonly [number, number] = [546, 570];

/**
 * Where each slot is, computed from the zones so slots move with the scroll as beds grow. The veranda's are in its
 * own coordinates (it starts at 0); the others are offsets into their zone. Every slot is inside its zone, none is
 * over the stepping stones, and everything stands on the ground (`y` is its foot).
 */
export function slotPositions(layout: ScrollLayout): SlotPos[] {
  const out: SlotPos[] = [];
  const zoneOf = (kind: ZoneKind) => layout.zones.find((z) => z.kind === kind);
  const add = (zone: Zone, local: string, dx: number, y: number) => {
    const base = STATIC_SLOTS.find((s) => s.id === local);
    if (base) out.push({ id: base.id, kind: base.kind, x: zone.x + dx, y, zone: zone.id, label: base.label });
  };

  const veranda = zoneOf('veranda');
  if (veranda) {
    add(veranda, 'veranda.step', 150, 428);
    add(veranda, 'veranda.floor-1', 96, 380);
    add(veranda, 'veranda.floor-2', 236, 382);
    add(veranda, 'veranda.eave', 240, 78);
    add(veranda, 'veranda.basket', 200, 342);
  }
  for (const bed of layout.zones.filter((z) => z.kind === 'bed')) {
    out.push({ id: `bed.${bed.bed}.corner`, kind: 'corner', x: bed.x + bed.width - 34, y: 416, zone: bed.id, label: 'Far corner of the bed' });
  }
  const pond = zoneOf('pond');
  if (pond) {
    // Beside the path, under the last beds, between them and the pond.
    [150, 90, 30].forEach((back, i) => {
      const base = STATIC_SLOTS.find((s) => s.id === `path.side-${i + 1}`)!;
      const bed = layout.zones.filter((z) => z.kind === 'bed').pop();
      out.push({ id: base.id, kind: base.kind, x: pond.x - back, y: 544, zone: bed?.id ?? pond.id, label: base.label });
    });
    add(pond, 'pond.shore', 205, 544);
    add(pond, 'pond.edge', 130, 534);
    add(pond, 'pond.bridge', 160, 500);
    add(pond, 'pond.koi-1', 100, 480);
    add(pond, 'pond.koi-2', 160, 470);
    add(pond, 'pond.koi-3', 220, 490);
  }
  const hill = zoneOf('hill');
  if (hill) {
    add(hill, 'hill.foot', 110, 544);
    add(hill, 'hill.bench', 248, 544);
  }
  const gate = zoneOf('gate');
  if (gate) add(gate, 'gate.side', 215, 556);
  return out;
}

/** How wide the stall stands in the scene: the shop is a building, drawn 1.7 times its own art. */
export const STALL_W = 150;
export const STALL_SCALE = 1.7;

/** The stall (土産屋): in the square past the gate, its ground centre. */
export function stallPosition(layout: ScrollLayout): { x: number; y: number; width: number } | null {
  const gate = layout.zones.find((z) => z.kind === 'gate');
  return gate ? { x: gate.x + 330, y: 566, width: STALL_W } : null;
}

/** The 道標 (milestone) "東海道 →" beside the stall, past it: its ground centre. Never over a slot (docs/pc-garden-journey.md 4). */
export function milestonePosition(layout: ScrollLayout): { x: number; y: number; width: number } | null {
  const gate = layout.zones.find((z) => z.kind === 'gate');
  return gate ? { x: gate.x + 440, y: 566, width: 36 } : null;
}
