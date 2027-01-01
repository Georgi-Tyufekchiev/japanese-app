import { PAPER, STATION_POINTS, type Point } from './route';

/**
 * Looking at the map (docs/pc-garden.md 12.2): the sheet fits the window at zoom 1, and zooming or dragging is for
 * looking closer, never for getting anywhere. A view is the map point at its centre and a zoom (1 = the whole sheet).
 * Pure.
 */
export interface View {
  cx: number;
  cy: number;
  zoom: number;
}

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 6;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The whole sheet. */
export const wholeSheet = (): View => ({ cx: PAPER.width / 2, cy: PAPER.height / 2, zoom: 1 });

/**
 * The part of the sheet a view shows: x, y, width, height in map units. Never outside the paper. `aspect` is the shape of
 * the stage (width / height): the view shows more of the paper on the longer side, as far as the paper goes.
 */
export function viewBox(view: View, aspect: number = PAPER.width / PAPER.height): { x: number; y: number; w: number; h: number } {
  const paper = PAPER.width / PAPER.height;
  const w0 = PAPER.width / view.zoom;
  const h0 = PAPER.height / view.zoom;
  const w = aspect > paper ? Math.min(h0 * aspect, PAPER.width) : w0;
  const h = aspect < paper ? Math.min(w0 / aspect, PAPER.height) : h0;
  return { x: clamp(view.cx - w / 2, 0, PAPER.width - w), y: clamp(view.cy - h / 2, 0, PAPER.height - h), w, h };
}

/** Where that box sits on a stage of this size: it is fitted whole and centred (the svg's own rule), so one side may be spare. */
export function fitOnStage(box: { w: number; h: number }, width: number, height: number) {
  const scale = Math.min(width / box.w, height / box.h) || 1;
  return { scale, left: (width - box.w * scale) / 2, top: (height - box.h * scale) / 2 };
}

/** The same view with its centre and zoom brought inside the paper. */
export function clampView(view: View, aspect?: number): View {
  const zoom = clamp(view.zoom, MIN_ZOOM, MAX_ZOOM);
  const box = viewBox({ ...view, zoom }, aspect);
  return { cx: box.x + box.w / 2, cy: box.y + box.h / 2, zoom };
}

/** Zoom by `factor`, keeping the map point `at` where it is on screen. */
export function zoomAt(view: View, factor: number, at: Point, aspect?: number): View {
  const zoom = clamp(view.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  const k = view.zoom / zoom;
  return clampView({ cx: at.x + (view.cx - at.x) * k, cy: at.y + (view.cy - at.y) * k, zoom }, aspect);
}

/** Drag by map units. */
export const pan = (view: View, dx: number, dy: number, aspect?: number): View =>
  clampView({ ...view, cx: view.cx + dx, cy: view.cy + dy }, aspect);

/**
 * How much the stamps shrink against the map: they grow only a little as the view zooms in, so zooming pulls the
 * stations apart until the stamps no longer overlap.
 */
export const markScale = (zoom: number): number => zoom ** -0.7;

/** A view that shows stations `from` to `to` with some room around them (never closer than MAX_ZOOM, never wider than the sheet). */
export function frameStations(from: number, to: number): View {
  const pts = STATION_POINTS.slice(Math.max(0, from), Math.min(STATION_POINTS.length - 1, to) + 1);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs) + 220;
  const h = Math.max(...ys) - Math.min(...ys) + 220;
  const zoom = clamp(Math.min(PAPER.width / w, PAPER.height / h), MIN_ZOOM, 4);
  return clampView({ cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2, zoom });
}

/** Where a new session starts: on the stretch walked, with a few stations ahead. */
export const startingView = (legs: number): View => frameStations(Math.max(0, legs - 6), legs + 4);

/** Slide a view just enough that `point` is inside it (with `margin` map units to spare); the zoom is kept. */
export function keepVisible(view: View, point: Point, margin = 90, aspect?: number): View {
  const box = viewBox(view, aspect);
  const dx = point.x < box.x + margin ? point.x - margin - box.x : point.x > box.x + box.w - margin ? point.x + margin - (box.x + box.w) : 0;
  const dy = point.y < box.y + margin ? point.y - margin - box.y : point.y > box.y + box.h - margin ? point.y + margin - (box.y + box.h) : 0;
  return dx === 0 && dy === 0 ? view : pan(view, dx, dy, aspect);
}
