import { pencilModeDecision, smoothPath, type TouchKind } from '@/utils/ink';
import type { Point } from '@/utils/strokeLabels';

/**
 * Pen input on the PC (docs/pc-reader.md 4.9). The browser says which device touched (`PointerEvent.pointerType`),
 * so KanjiApp's rule for a real Pencil applies: the pen always draws, and once it has been used the mouse (and a
 * finger on a touch screen) no longer does. Strokes keep KanjiApp's points in the 109 x 109 KanjiVG box, plus a
 * width per point from the pen's pressure.
 */

/** Ink width in viewBox units, as KanjiApp's canvas. */
export const INK_WIDTH = 3.6;

export interface InkStroke {
  points: Point[];
  /** Width at each point (viewBox units); all INK_WIDTH without pressure. */
  widths: number[];
}

export function touchKind(pointerType: string): TouchKind {
  if (pointerType === 'pen') return 'pencil';
  if (pointerType === 'mouse' || pointerType === 'touch') return 'finger';
  return null;
}

/** Whether a pointer going down starts a stroke. */
export function startsStroke(pointerType: string, penSeen: boolean): boolean {
  return pencilModeDecision(touchKind(pointerType), penSeen) !== 'ignore';
}

/** A brush-like width from the pen's pressure (0-1; browsers report 0.5 for a pen without pressure). */
export function inkWidth(pointerType: string, pressure: number): number {
  if (pointerType !== 'pen' || !Number.isFinite(pressure) || pressure <= 0) return INK_WIDTH;
  return INK_WIDTH * (0.55 + 0.9 * Math.min(1, pressure));
}

const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const r = (n: number) => Math.round(n * 100) / 100;
const pt = (p: Point) => `${r(p[0])},${r(p[1])}`;

/**
 * The stroke as SVG paths to draw with round caps: one smoothed path when its width doesn't change, else one
 * piece of the same quadratic smoothing (utils/ink.ts `smoothPath`) per point, each with that point's width.
 */
export function strokeSegments(stroke: InkStroke): { d: string; width: number }[] {
  const { points, widths } = stroke;
  if (points.length < 3 || widths.every((w) => w === widths[0])) {
    return points.length === 0 ? [] : [{ d: smoothPath(points), width: widths[0] ?? INK_WIDTH }];
  }
  const last = points.length - 1;
  const segments = [{ d: `M${pt(points[0])}L${pt(mid(points[0], points[1]))}`, width: widths[0] }];
  for (let i = 1; i < last; i += 1) {
    const from = mid(points[i - 1], points[i]);
    const to = i + 1 === last ? points[last] : mid(points[i], points[i + 1]);
    segments.push({ d: `M${pt(from)}Q${pt(points[i])} ${pt(to)}`, width: widths[i] });
  }
  return segments;
}
