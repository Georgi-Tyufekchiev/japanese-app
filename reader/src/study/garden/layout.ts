import { bedLabel, bedsFrom, isGraduated, type BedKey, type Plant } from '@/utils/garden';

import { roadWidth, type RoadSpan } from './roadLayout';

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
const GATE_W = 190;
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
  /** The garden's width, veranda to gate: what the overview fits. */
  width: number;
  /** The whole scroll: the garden and the Tōkaidō beyond the gate. */
  sceneWidth: number;
  /** The road after the gate (docs/pc-garden.md 4.2). */
  road: RoadSpan;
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
  const road = { x, width: roadWidth() };
  return { width: x, sceneWidth: x + road.width, road, zones, plants: placed };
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
