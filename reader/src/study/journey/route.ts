import { TOTAL_LEGS } from '@/utils/roads';

/**
 * The Tōkaidō as a map (docs/pc-garden-journey.md 3): the 55 stations at their real positions, projected onto a sheet of
 * paper, and the route as one smooth curve through them. Station numbers are the journey's legs (utils/roads.ts): 0 is
 * 日本橋, 54 is 京都. Pure. The positions are to two decimals, from memory of the geography: painterly, not survey-grade.
 */

/** [latitude, longitude] of each station, in the order of `utils/tokaido.ts`. */
export const STATION_GEO: readonly (readonly [number, number])[] = [
  [35.68, 139.77], [35.61, 139.74], [35.53, 139.71], [35.48, 139.63], [35.45, 139.59], // 日本橋 品川 川崎 神奈川 保土ヶ谷
  [35.4, 139.53], [35.34, 139.49], [35.33, 139.35], [35.31, 139.31], [35.26, 139.15], // 戸塚 藤沢 平塚 大磯 小田原
  [35.2, 139.03], [35.12, 138.92], [35.1, 138.86], [35.14, 138.8], [35.15, 138.69], // 箱根 三島 沼津 原 吉原
  [35.12, 138.6], [35.1, 138.57], [35.05, 138.52], [35.02, 138.49], [34.98, 138.38], // 蒲原 由比 興津 江尻 府中
  [34.95, 138.35], [34.9, 138.29], [34.87, 138.26], [34.84, 138.18], [34.83, 138.13], // 鞠子 岡部 藤枝 島田 金谷
  [34.81, 138.09], [34.77, 138.01], [34.75, 137.93], [34.73, 137.85], [34.7, 137.73], // 日坂 掛川 袋井 見附 浜松
  [34.68, 137.62], [34.71, 137.58], [34.72, 137.49], [34.74, 137.43], [34.77, 137.39], // 舞阪 荒井 白須賀 二川 吉田
  [34.83, 137.35], [34.84, 137.32], [34.88, 137.24], [34.95, 137.17], [35.0, 137.05], // 御油 赤坂 藤川 岡崎 池鯉鮒
  [35.07, 136.95], [35.13, 136.91], [35.06, 136.68], [34.97, 136.62], [34.88, 136.54], // 鳴海 宮 桑名 四日市 石薬師
  [34.87, 136.51], [34.86, 136.45], [34.86, 136.39], [34.9, 136.31], [34.96, 136.27], // 庄野 亀山 関 坂下 土山
  [34.97, 136.17], [34.99, 136.09], [35.02, 135.96], [35.01, 135.86], [35.01, 135.77], // 水口 石部 草津 大津 京都
];

/** The sheet of paper, in map units. About 4.2 units to the kilometre; the sea fills the south. */
export const PAPER = { width: 1800, height: 760 } as const;
export const UNITS_PER_KM = 4.2;
const KM_PER_DEG_LAT = 111.2;
const KM_PER_DEG_LON = 111.3 * Math.cos((35 * Math.PI) / 180);
const WEST = 135.77;
const NORTH = 35.68;
/** Paper left of Kyoto (Lake Biwa and the hills) and above the northernmost station. */
const MARGIN_W = 133;
const MARGIN_N = 100;

export interface Point {
  x: number;
  y: number;
}

/** Map units of a place: west is left, north is up (so Kyoto is on the left, Nihonbashi on the right). */
export function project(lat: number, lon: number): Point {
  return {
    x: MARGIN_W + (lon - WEST) * KM_PER_DEG_LON * UNITS_PER_KM,
    y: MARGIN_N + (NORTH - lat) * KM_PER_DEG_LAT * UNITS_PER_KM,
  };
}

export const STATION_POINTS: readonly Point[] = STATION_GEO.map(([lat, lon]) => project(lat, lon));

const at = (i: number): Point => STATION_POINTS[Math.max(0, Math.min(TOTAL_LEGS, i))];

type Bezier = [Point, Point, Point, Point];

/** One leg's cubic Bézier (Catmull-Rom through the stations, so the route is smooth where legs meet). */
function legBezier(leg: number): Bezier {
  const p0 = at(leg - 1);
  const p1 = at(leg);
  const p2 = at(leg + 1);
  const p3 = at(leg + 2);
  return [
    p1,
    { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
    { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
    p2,
  ];
}

function bezierAt([a, b, c, d]: Bezier, t: number): Point {
  const u = 1 - t;
  const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return { x: w[0] * a.x + w[1] * b.x + w[2] * c.x + w[3] * d.x, y: w[0] * a.y + w[1] * b.y + w[2] * c.y + w[3] * d.y };
}

/** Where on the route: leg `leg` (the one starting at that station), `t` of the way along it (0..1). Clamped to the route. */
export function pointAt(leg: number, t: number): Point {
  if (leg >= TOTAL_LEGS) return at(TOTAL_LEGS);
  if (leg < 0) return at(0);
  return bezierAt(legBezier(Math.floor(leg)), Math.min(1, Math.max(0, t)));
}

const fmt = (n: number) => n.toFixed(1);

/** The route from station `from` to station `to` as an SVG path (`M … C …`); empty when there is nothing between. */
export function routePath(from: number, to: number): string {
  const a = Math.max(0, Math.floor(from));
  const b = Math.min(TOTAL_LEGS, Math.floor(to));
  if (b <= a) return '';
  let d = `M${fmt(at(a).x)},${fmt(at(a).y)}`;
  for (let leg = a; leg < b; leg++) {
    const [, c1, c2, end] = legBezier(leg);
    d += ` C${fmt(c1.x)},${fmt(c1.y)} ${fmt(c2.x)},${fmt(c2.y)} ${fmt(end.x)},${fmt(end.y)}`;
  }
  return d;
}

/** The station nearest to a point of the map. */
export function nearestStation(x: number, y: number): number {
  let best = 0;
  let bestDistance = Infinity;
  STATION_POINTS.forEach((p, i) => {
    const distance = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  });
  return best;
}

/** Keyboard stepping: `by` stations along the route (+1 toward 京都), stopping at the ends. */
export const stepStation = (station: number, by: number) => Math.max(0, Math.min(TOTAL_LEGS, station + by));
