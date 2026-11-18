import type { Point } from './strokeLabels';

/** Drawn points closer than this (viewBox units) to the previous one are dropped as jitter. */
export const MIN_POINT_DISTANCE = 0.6;

export function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function polylineLength(points: Point[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i += 1) length += distance(points[i - 1], points[i]);
  return length;
}

/** Appends a point unless it is within MIN_POINT_DISTANCE of the last one. Returns the same array if unchanged. */
export function appendPoint(points: Point[], point: Point): Point[] {
  const last = points[points.length - 1];
  if (last && distance(last, point) < MIN_POINT_DISTANCE) return points;
  return [...points, point];
}

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * SVG path through drawn points, smoothed with quadratic curves: each point is a control point and the
 * curve passes through the midpoints between consecutive points. A single point becomes a dot.
 */
export function smoothPath(points: Point[]): string {
  if (points.length === 0) return '';
  const [first] = points;
  if (points.length === 1) return `M${round(first[0])},${round(first[1])}l0.01,0`;
  if (points.length === 2) {
    return `M${round(first[0])},${round(first[1])}L${round(points[1][0])},${round(points[1][1])}`;
  }
  let d = `M${round(first[0])},${round(first[1])}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const [cx, cy] = points[i];
    const [nx, ny] = points[i + 1];
    d += `Q${round(cx)},${round(cy)} ${round((cx + nx) / 2)},${round((cy + ny) / 2)}`;
  }
  const last = points[points.length - 1];
  return `${d}L${round(last[0])},${round(last[1])}`;
}

/** A stroke that has travelled less than this (viewBox units) still looks like a resting palm. */
export const PALM_MAX_TRAVEL = 4;
/** A finished stroke this short that was held at least PALM_MIN_HOLD_MS was a resting palm, not a dot. */
export const PALM_REST_MAX_TRAVEL = 1.5;
export const PALM_MIN_HOLD_MS = 450;

/**
 * Pencil Mode palm guard. When a second touch lands while a stroke is in progress, the newer touch
 * takes over if the current stroke has barely moved (a palm that landed before the Pencil).
 */
export function shouldYieldToNewTouch(current: Point[]): boolean {
  return polylineLength(current) < PALM_MAX_TRAVEL;
}

/** Pencil Mode palm guard: drop a finished "stroke" that was held in place, as a resting palm is. */
export function isRestingTouch(points: Point[], heldMs: number): boolean {
  return heldMs >= PALM_MIN_HOLD_MS && polylineLength(points) < PALM_REST_MAX_TRAVEL;
}

/** Apple Pencil or finger, as the installed app reports it; null when unknown (no native module). */
export type TouchKind = 'pencil' | 'finger' | null;

/**
 * Pencil Mode with real touch types (installed app): Apple Pencil always draws, and once it has been
 * used, fingers and palms never do. Until then, and without the native module, the timing guard above decides.
 */
export function pencilModeDecision(kind: TouchKind, pencilSeen: boolean): 'draw' | 'ignore' | 'guard' {
  if (kind === 'pencil') return 'draw';
  if (kind === 'finger' && pencilSeen) return 'ignore';
  return 'guard';
}
