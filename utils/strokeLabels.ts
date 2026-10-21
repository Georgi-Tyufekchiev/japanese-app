export type Point = [number, number];

const CURVE_STEPS = 6;

/**
 * Approximates an SVG path (the subset KanjiVG uses: M L H V C S Z, absolute and relative) as a
 * polyline of sample points.
 */
export function samplePath(d: string): Point[] {
  const tokens = d.match(/[MmLlHhVvCcSsZz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const points: Point[] = [];
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  // Second control point of the previous cubic, for the S shorthand's reflection.
  let lastCtrl: Point | null = null;
  let command = '';
  let i = 0;
  const num = () => Number(tokens[i++]);
  const cubic = (c1: Point, c2: Point, end: Point) => {
    for (let s = 1; s <= CURVE_STEPS; s += 1) {
      const t = s / CURVE_STEPS;
      const u = 1 - t;
      points.push([
        u * u * u * x + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * end[0],
        u * u * u * y + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * end[1],
      ]);
    }
    lastCtrl = c2;
    [x, y] = end;
  };

  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i])) command = tokens[i++];
    const rel = command === command.toLowerCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    switch (command.toUpperCase()) {
      case 'M':
        x = ox + num();
        y = oy + num();
        startX = x;
        startY = y;
        points.push([x, y]);
        lastCtrl = null;
        // Further coordinate pairs after a moveto are implicit linetos.
        command = rel ? 'l' : 'L';
        break;
      case 'L':
        x = ox + num();
        y = oy + num();
        points.push([x, y]);
        lastCtrl = null;
        break;
      case 'H':
        x = ox + num();
        points.push([x, y]);
        lastCtrl = null;
        break;
      case 'V':
        y = oy + num();
        points.push([x, y]);
        lastCtrl = null;
        break;
      case 'C': {
        const c1: Point = [ox + num(), oy + num()];
        const c2: Point = [ox + num(), oy + num()];
        cubic(c1, c2, [ox + num(), oy + num()]);
        break;
      }
      case 'S': {
        const prev: Point | null = lastCtrl;
        const c1: Point = prev ? [2 * x - prev[0], 2 * y - prev[1]] : [x, y];
        const c2: Point = [ox + num(), oy + num()];
        cubic(c1, c2, [ox + num(), oy + num()]);
        break;
      }
      case 'Z':
        x = startX;
        y = startY;
        points.push([x, y]);
        lastCtrl = null;
        break;
      default:
        // Unknown command: skip its token so malformed data cannot loop forever.
        i += 1;
    }
  }
  return points.filter(([px, py]) => Number.isFinite(px) && Number.isFinite(py));
}

interface PlaceOptions {
  /** Size of the square drawing box (KanjiVG: 109). */
  box: number;
  /** Extra points labels should keep away from, e.g. practice grid lines. */
  obstacles?: Point[];
}

const RADII = [6, 8.5, 11];
const ANGLES = Array.from({ length: 16 }, (_, k) => (k * Math.PI) / 8);
/** Rough half-extent of a stroke number in viewBox units; labels closer than this to ink collide. */
const LABEL_RADIUS = 4;
const MARGIN = 5;

function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/**
 * Chooses where to draw each stroke's order number: near its start point, but in the clearest spot
 * away from all strokes, the given obstacles and numbers already placed. Ties favour the position
 * "behind" the stroke (opposite its initial direction), the convention of printed stroke charts.
 */
export function placeStrokeLabels(
  strokePaths: string[],
  strokeStarts: (Point | null)[],
  { box, obstacles = [] }: PlaceOptions,
): (Point | null)[] {
  const samples = strokePaths.map(samplePath);
  const ink = [...samples.flat(), ...obstacles];
  const placed: Point[] = [];

  return strokeStarts.map((start, index) => {
    const own = samples[index] ?? [];
    const origin = start ?? own[0];
    if (!origin) return null;
    const ahead = own.find((p) => distance(p, origin) > 0.5);
    const back = ahead ? Math.atan2(origin[1] - ahead[1], origin[0] - ahead[0]) : (-3 * Math.PI) / 4;

    let best: Point | null = null;
    let bestScore = -Infinity;
    for (const radius of RADII) {
      for (const angle of ANGLES) {
        const candidate: Point = [origin[0] + radius * Math.cos(angle), origin[1] + radius * Math.sin(angle)];
        if (
          candidate[0] < MARGIN ||
          candidate[0] > box - MARGIN ||
          candidate[1] < MARGIN ||
          candidate[1] > box - MARGIN
        ) {
          continue;
        }
        let inkClearance = Infinity;
        for (const p of ink) inkClearance = Math.min(inkClearance, distance(candidate, p));
        let labelClearance = Infinity;
        for (const p of placed) labelClearance = Math.min(labelClearance, distance(candidate, p));
        // Clearance only matters up to the point where nothing touches; beyond that prefer
        // staying close to the start and behind the stroke.
        const clear = Math.min(inkClearance, LABEL_RADIUS * 1.5) + Math.min(labelClearance, LABEL_RADIUS * 2.5);
        const facing = Math.cos(angle - back);
        const score = clear * 4 + facing * 2 - radius * 0.6;
        if (score > bestScore) {
          bestScore = score;
          best = candidate;
        }
      }
    }
    const chosen = best ?? origin;
    placed.push(chosen);
    return chosen;
  });
}

/** Sample points along the dashed 2x2 practice grid, as obstacles for label placement. */
export function gridObstacles(box: number, step = 3): Point[] {
  const half = box / 2;
  const points: Point[] = [];
  for (let t = 0; t <= box; t += step) points.push([half, t], [t, half]);
  return points;
}
