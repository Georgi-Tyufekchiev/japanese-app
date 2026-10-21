import { distance, polylineLength } from './ink';
import { samplePath, type Point } from './strokeLabels';

/**
 * Lenient stroke feedback for self-checked writing. It only reports what clearly matters for writing
 * kanji correctly: a stroke drawn in the wrong direction, or strokes written in a different order.
 * Length, position, size and proportions are deliberately ignored; the drawing is first moved and
 * scaled onto the reference so handwriting that is small, off-centre or a bit uneven is not penalised.
 */

export type StrokeIssue =
  /** Drawn stroke `drawn` (0-based) runs opposite to reference stroke `reference`. */
  | { kind: 'reversed'; drawn: number; reference: number }
  /** Drawn stroke `drawn` matches reference stroke `reference`, which should come at a different point. */
  | { kind: 'order'; drawn: number; reference: number };

export interface StrokeFeedback {
  issues: StrokeIssue[];
  /** Too many order differences to point at individual strokes. */
  orderLooksDifferent: boolean;
  /** Whether stroke order could be checked (drawn and reference stroke counts match). */
  orderChecked: boolean;
}

const RESAMPLE = 16;
/** Reference strokes shorter than this (viewBox units of 109) are dots; their direction is not judged. */
const MIN_DIRECTION_LENGTH = 14;
/** A stroke is reversed when its reversed fit is at most this fraction of its forward fit... */
const REVERSED_RATIO = 0.5;
/** ...and the forward fit is at least this poor (mean distance in viewBox units). */
const REVERSED_MIN_ERROR = 8;
/** Out of order when another reference stroke fits at most this fraction as badly as its own... */
const ORDER_RATIO = 0.4;
/** ...its own fits at least this poorly... */
const ORDER_MIN_ERROR = 18;
/** ...and the other fits reasonably well. */
const ORDER_MAX_MATCH_ERROR = 14;

/** `count` points spaced evenly along a polyline. */
export function resample(points: Point[], count = RESAMPLE): Point[] {
  if (points.length === 0) return [];
  if (points.length === 1) return Array.from({ length: count }, () => points[0]);
  const total = polylineLength(points);
  if (total === 0) return Array.from({ length: count }, () => points[0]);
  const result: Point[] = [points[0]];
  let segment = 1;
  let walked = 0;
  for (let k = 1; k < count - 1; k += 1) {
    const target = (total * k) / (count - 1);
    while (segment < points.length - 1 && walked + distance(points[segment - 1], points[segment]) < target) {
      walked += distance(points[segment - 1], points[segment]);
      segment += 1;
    }
    const a = points[segment - 1];
    const b = points[segment];
    const length = distance(a, b) || 1;
    const t = Math.min(1, Math.max(0, (target - walked) / length));
    result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  result.push(points[points.length - 1]);
  return result;
}

function bounds(strokes: Point[][]): { cx: number; cy: number; size: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const stroke of strokes) {
    for (const [x, y] of stroke) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, size: Math.max(maxX - minX, maxY - minY, 1) };
}

/** Moves and uniformly scales the drawing so its bounding box matches the reference's. */
function normalise(drawn: Point[][], reference: Point[][]): Point[][] {
  const from = bounds(drawn);
  const to = bounds(reference);
  const scale = to.size / from.size;
  return drawn.map((stroke) =>
    stroke.map(([x, y]) => [to.cx + (x - from.cx) * scale, to.cy + (y - from.cy) * scale] as Point),
  );
}

/** Mean distance between two equally resampled strokes, compared in the same or opposite direction. */
function fit(a: Point[], b: Point[]): { forward: number; backward: number } {
  let forward = 0;
  let backward = 0;
  for (let i = 0; i < a.length; i += 1) {
    forward += distance(a[i], b[i]);
    backward += distance(a[i], b[b.length - 1 - i]);
  }
  return { forward: forward / a.length, backward: backward / a.length };
}

/**
 * Greedy one-to-one matching of n drawn to n reference strokes: repeatedly pairs the closest free
 * drawn and reference stroke. Returns the reference index for each drawn stroke.
 */
function assignStrokes(n: number, cost: (drawn: number, reference: number) => number): number[] {
  const pairs: { i: number; j: number; c: number }[] = [];
  for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) pairs.push({ i, j, c: cost(i, j) });
  // Ties go to the stroke's own number, so equal fits never count as an order change.
  pairs.sort((a, b) => a.c - b.c || Number(b.i === b.j) - Number(a.i === a.j));
  const partner = new Array<number>(n).fill(-1);
  const taken = new Set<number>();
  for (const { i, j } of pairs) {
    if (partner[i] >= 0 || taken.has(j)) continue;
    partner[i] = j;
    taken.add(j);
  }
  return partner;
}

/**
 * Compares a drawing with the KanjiVG reference. Returns no issues unless a problem is clear-cut;
 * at most one issue per drawn stroke.
 */
export function analyseStrokes(drawn: Point[][], referencePaths: string[]): StrokeFeedback {
  const strokes = drawn.filter((s) => s.length > 0);
  const reference = referencePaths.map(samplePath).filter((s) => s.length > 0);
  const none: StrokeFeedback = { issues: [], orderLooksDifferent: false, orderChecked: false };
  if (strokes.length === 0 || reference.length === 0) return none;

  const ref = reference.map((s) => resample(s));
  const refLengths = reference.map(polylineLength);
  const mine = normalise(strokes, reference).map((s) => resample(s));
  const fits = mine.map((m) => ref.map((r) => fit(m, r)));
  const best = (i: number, j: number) => Math.min(fits[i][j].forward, fits[i][j].backward);

  const issues: StrokeIssue[] = [];
  const orderChecked = strokes.length === reference.length;
  let orderProblems = 0;
  // Pair drawn and reference strokes one-to-one, closest pairs first, so a stroke written a bit off
  // in a dense kanji cannot claim a neighbour that already has a much better partner.
  const partner = orderChecked ? assignStrokes(mine.length, best) : [];

  for (let i = 0; i < mine.length; i += 1) {
    // The reference stroke this one corresponds to: its own number when counts match, else the best fit.
    let target = i;
    if (orderChecked) {
      const other = partner[i];
      const own = best(i, i);
      if (
        other !== i &&
        own >= ORDER_MIN_ERROR &&
        best(i, other) <= ORDER_MAX_MATCH_ERROR &&
        best(i, other) <= own * ORDER_RATIO
      ) {
        issues.push({ kind: 'order', drawn: i, reference: other });
        orderProblems += 1;
        continue;
      }
    } else {
      target = ref.reduce((bestJ, _, j) => (best(i, j) < best(i, bestJ) ? j : bestJ), 0);
      // Without matching counts only judge direction where the correspondence is unambiguous.
      if (best(i, target) > ORDER_MAX_MATCH_ERROR) continue;
    }

    const { forward, backward } = fits[i][target];
    if (refLengths[target] >= MIN_DIRECTION_LENGTH && forward >= REVERSED_MIN_ERROR && backward <= forward * REVERSED_RATIO) {
      issues.push({ kind: 'reversed', drawn: i, reference: target });
    }
  }

  // Many order differences usually mean a different overall order (or a very different drawing):
  // one general hint is more useful than marking most strokes.
  const orderLooksDifferent = orderChecked && orderProblems > Math.max(2, mine.length / 2);
  return {
    issues: orderLooksDifferent ? issues.filter((issue) => issue.kind !== 'order') : issues,
    orderLooksDifferent,
    orderChecked,
  };
}

/** One short sentence for the feedback line under the canvas. */
export function describeFeedback(feedback: StrokeFeedback): { text: string; ok: boolean } {
  const reversed = feedback.issues.filter((i) => i.kind === 'reversed');
  const order = feedback.issues.filter((i) => i.kind === 'order');
  const numbers = (list: StrokeIssue[]) => list.map((i) => i.reference + 1).join(', ');
  const parts: string[] = [];
  if (reversed.length === 1) parts.push(`Stroke ${numbers(reversed)} looks backwards: it starts at the dot.`);
  else if (reversed.length > 1) parts.push(`Strokes ${numbers(reversed)} look backwards: each starts at its dot.`);
  if (feedback.orderLooksDifferent) {
    parts.push('The stroke order looks different from the reference; try the replay.');
  } else if (order.length > 0) {
    parts.push(
      order
        .map((i) => `Your stroke ${i.drawn + 1} looks like stroke ${i.reference + 1}.`)
        .slice(0, 2)
        .join(' '),
    );
  }
  if (parts.length > 0) return { text: parts.join(' '), ok: false };
  return {
    text: feedback.orderChecked ? 'Stroke order and directions look right.' : 'Stroke directions look right.',
    ok: true,
  };
}
