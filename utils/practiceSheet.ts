import type { Point } from './strokeLabels';

/** KanjiVG box each square's strokes are stored in, like the writing canvas. */
const VIEWBOX = 109;
/** Squares per row and per column: few and large, so complex kanji have room. */
export const SHEET_SIDE = 3;
/** Space between squares. */
export const SHEET_GAP = 10;
/** Opacity of the first and the last tracing square: the model fades along the first row. */
const TRACE_OPACITY: readonly [number, number] = [0.38, 0.12];

export interface SheetLayout {
  columns: number;
  rows: number;
  /** Side of one square, in points. */
  cell: number;
}

/**
 * The 3 x 3 grid of practice squares, as large as fits a `width` x `height` area without scrolling
 * (scrolling would fight the pen).
 */
export function sheetLayout(width: number, height: number): SheetLayout {
  const side = (length: number) => Math.floor((length - SHEET_GAP * (SHEET_SIDE - 1)) / SHEET_SIDE);
  return { columns: SHEET_SIDE, rows: SHEET_SIDE, cell: Math.max(0, Math.min(side(width), side(height))) };
}

/** Width and height of the whole grid, in points. */
export function sheetSize({ columns, rows, cell }: SheetLayout): { width: number; height: number } {
  return { width: columns * cell + (columns - 1) * SHEET_GAP, height: rows * cell + (rows - 1) * SHEET_GAP };
}

/** Top-left corner of square `index` (row by row), in points from the grid's corner. */
export function cellOrigin(index: number, { columns, cell }: SheetLayout): Point {
  return [(index % columns) * (cell + SHEET_GAP), Math.floor(index / columns) * (cell + SHEET_GAP)];
}

/** The square a stroke starting at `point` (in grid points) belongs to; a start in a gap goes to the nearest. */
export function cellAt([x, y]: Point, layout: SheetLayout): number {
  const pitch = layout.cell + SHEET_GAP;
  const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n));
  const column = clamp(Math.floor((x + SHEET_GAP / 2) / pitch), layout.columns - 1);
  const row = clamp(Math.floor((y + SHEET_GAP / 2) / pitch), layout.rows - 1);
  return row * layout.columns + column;
}

/** A stroke in grid points, moved into square `index`'s own 109x109 box (clamped to it, like the canvas). */
export function toCellStroke(points: Point[], index: number, layout: SheetLayout): Point[] {
  const [left, top] = cellOrigin(index, layout);
  const scale = VIEWBOX / layout.cell;
  const clamp = (n: number) => Math.min(VIEWBOX, Math.max(0, n));
  return points.map(([x, y]) => [clamp((x - left) * scale), clamp((y - top) * scale)]);
}

/** Opacity of the faded model in square `index` of the first row (`traceCount` squares), or 0 for an empty square. */
export function traceOpacity(index: number, traceCount: number): number {
  if (index >= traceCount) return 0;
  if (traceCount === 1) return TRACE_OPACITY[0];
  const [first, last] = TRACE_OPACITY;
  return first + ((last - first) * index) / (traceCount - 1);
}
