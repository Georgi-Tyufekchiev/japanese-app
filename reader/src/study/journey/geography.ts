import { PAPER, project, type Point } from './route';

/**
 * What the route map paints besides the road (docs/pc-garden-journey.md 3): the sea, the lakes, the rivers, the mountains
 * and Fuji, each at its true place as [latitude, longitude]. Drawn by hand from memory of the geography: painterly, not
 * survey-grade, but every station is on land and the ferry crosses water (tests). Pure.
 */
type LatLon = readonly [number, number];

/**
 * The sea, as one polygon that walks the south coast from the east edge of the paper to the west edge (land on its right
 * hand), then closes along the bottom of the paper: Boso, Edo Bay, Miura, Sagami Bay, Izu, Suruga Bay, Omaezaki,
 * Enshū-nada, Atsumi with Mikawa Bay, Chita, Ise Bay and the coast of Ise.
 */
const COAST: LatLon[] = [
  [34.95, 140.2], [34.92, 139.95], [34.9, 139.86], [35.02, 139.82], [35.15, 139.8], [35.28, 139.85], [35.38, 139.92], [35.52, 139.95],
  [35.62, 139.9], [35.64, 139.82], [35.6, 139.77], [35.55, 139.74], [35.49, 139.71], [35.46, 139.68], [35.43, 139.64], [35.35, 139.66],
  [35.28, 139.7], [35.22, 139.74], [35.15, 139.72], [35.13, 139.65], [35.17, 139.58], [35.25, 139.55], [35.29, 139.52], [35.31, 139.5],
  [35.31, 139.42], [35.3, 139.35], [35.28, 139.31], [35.23, 139.15], [35.15, 139.14], [35.1, 139.08], [34.95, 139.1], [34.75, 139.0],
  [34.66, 138.95], [34.6, 138.85], [34.65, 138.76], [34.8, 138.77], [34.97, 138.8], [35.04, 138.85], [35.06, 138.86], [35.09, 138.8],
  [35.1, 138.7], [35.07, 138.6], [35.05, 138.57], [35.0, 138.52], [34.97, 138.49], [34.92, 138.38], [34.86, 138.33], [34.78, 138.3],
  [34.68, 138.23], [34.6, 138.22], [34.65, 138.12], [34.68, 138.0], [34.65, 137.9], [34.65, 137.8], [34.65, 137.7], [34.64, 137.62],
  [34.63, 137.5], [34.65, 137.4], [34.66, 137.3], [34.62, 137.2], [34.58, 137.08], [34.58, 137.02], [34.65, 137.1], [34.68, 137.2],
  [34.72, 137.3], [34.72, 137.35], [34.75, 137.25], [34.79, 137.2], [34.77, 137.1], [34.8, 137.0], [34.83, 136.98], [34.75, 136.97],
  [34.7, 136.96], [34.66, 136.93], [34.68, 136.88], [34.78, 136.85], [34.9, 136.83], [35.0, 136.84], [35.07, 136.88], [35.11, 136.84],
  [35.13, 136.78], [35.08, 136.7], [35.0, 136.65], [34.92, 136.62], [34.85, 136.6], [34.75, 136.58], [34.65, 136.5], [34.55, 136.45],
  [34.45, 136.35], [34.3, 136.3], [34.2, 135.3],
];

/** The paper's own corners close the sea: bottom-right first, then bottom-left. */
const CORNERS: [LatLon, LatLon] = [[34.15, 140.2], [34.15, 135.3]];

export const SEA: LatLon[] = [CORNERS[0], ...COAST, CORNERS[1]];

/** Lake Biwa (by 大津 and 草津) and Lake Hamana (by 舞阪 and 荒井). */
export const LAKES: { name: string; shore: LatLon[] }[] = [
  {
    name: 'biwa',
    shore: [[35.0, 135.9], [35.08, 135.84], [35.17, 135.88], [35.27, 135.94], [35.36, 136.03], [35.48, 136.1], [35.5, 136.2], [35.4, 136.27], [35.27, 136.25], [35.15, 136.16], [35.07, 136.05], [35.04, 135.98]],
  },
  { name: 'hamana', shore: [[34.725, 137.6], [34.74, 137.67], [34.8, 137.65], [34.82, 137.57], [34.77, 137.52], [34.73, 137.55]] },
];

/** The rivers that matter on the road: 六郷 (Kawasaki), 富士川, 大井川, 天竜川 and 瀬田川 (Ōtsu), from the hills to the sea. */
export const RIVERS: { name: string; course: LatLon[] }[] = [
  { name: 'rokugo', course: [[35.72, 139.35], [35.62, 139.55], [35.55, 139.69], [35.53, 139.73]] },
  { name: 'fuji', course: [[35.32, 138.57], [35.2, 138.6], [35.09, 138.64]] },
  { name: 'oi', course: [[35.25, 138.12], [35.05, 138.1], [34.9, 138.13], [34.83, 138.15], [34.78, 138.22], [34.775, 138.29]] },
  { name: 'tenryu', course: [[35.3, 137.85], [35.0, 137.82], [34.82, 137.8], [34.7, 137.79], [34.655, 137.8]] },
  { name: 'seta', course: [[34.985, 135.9], [34.93, 135.94], [34.87, 135.9], [34.8, 135.85]] },
];

/** Mountain groups: a centre, how many humps, and how wide (degrees of longitude). */
export const MOUNTAINS: { name: string; at: LatLon; humps: number; span: number; height: number }[] = [
  { name: 'hakone', at: [35.23, 139.02], humps: 4, span: 0.2, height: 62 },
  { name: 'tanzawa', at: [35.46, 139.12], humps: 3, span: 0.24, height: 44 },
  { name: 'suzuka', at: [34.95, 136.36], humps: 4, span: 0.16, height: 58 },
  { name: 'ibuki', at: [35.4, 136.35], humps: 3, span: 0.2, height: 46 },
  { name: 'akaishi', at: [35.35, 138.05], humps: 4, span: 0.3, height: 50 },
  { name: 'hida', at: [35.12, 137.5], humps: 3, span: 0.25, height: 40 },
];

/** Names on the water, each inside the sea (tests). */
export const SEA_LABELS: { text: string; at: LatLon }[] = [
  { text: '江戸湾', at: [35.45, 139.86] },
  { text: '相模灘', at: [35.0, 139.45] },
  { text: '駿河湾', at: [34.85, 138.55] },
  { text: '遠州灘', at: [34.45, 137.6] },
  { text: '伊勢湾', at: [34.85, 136.72] },
  { text: '太平洋', at: [34.3, 139.2] },
];

/** Fuji at its true place, seen from stations 10 to 20. */
export const FUJI: LatLon = [35.36, 138.73];

const toPoints = (shape: readonly LatLon[]): Point[] => shape.map(([lat, lon]) => project(lat, lon));

/** The same shapes in map units, for drawing. */
export const seaPoints = (): Point[] => toPoints(SEA);
export const lakePoints = (name: string): Point[] => toPoints(LAKES.find((l) => l.name === name)?.shore ?? []);
export const riverPoints = (name: string): Point[] => toPoints(RIVERS.find((r) => r.name === name)?.course ?? []);

function inside(shape: readonly Point[], x: number, y: number): boolean {
  let yes = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const a = shape[i];
    const b = shape[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) yes = !yes;
  }
  return yes;
}

const SEA_SHAPE = seaPoints();

/** Whether a place on the map is open sea. */
export const isSea = (lat: number, lon: number): boolean => {
  const p = project(lat, lon);
  return inside(SEA_SHAPE, p.x, p.y);
};

/** Whether a point in map units is open sea (for scattering wave marks). */
export const isSeaAt = (x: number, y: number): boolean => x > 0 && y > 0 && x < PAPER.width && y < PAPER.height && inside(SEA_SHAPE, x, y);

export const isInLake = (name: string, lat: number, lon: number): boolean => {
  const p = project(lat, lon);
  return inside(lakePoints(name), p.x, p.y);
};

/** The ferry over Ise Bay, 七里の渡し, is the leg from 宮 (41) to 桑名 (42). */
export const FERRY_LEG = 41;

/** A smooth open path through points (Catmull-Rom as cubic Béziers), as SVG. */
export function smoothPath(points: readonly Point[], close = false): string {
  const n = points.length;
  if (n < 2) return '';
  const at = (i: number) => (close ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  const f = (v: number) => v.toFixed(1);
  let d = `M${f(points[0].x)},${f(points[0].y)}`;
  const last = close ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    d += ` C${f(p1.x + (p2.x - p0.x) / 6)},${f(p1.y + (p2.y - p0.y) / 6)} ${f(p2.x - (p3.x - p1.x) / 6)},${f(p2.y - (p3.y - p1.y) / 6)} ${f(p2.x)},${f(p2.y)}`;
  }
  return close ? `${d} Z` : d;
}
