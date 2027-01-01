import { describe, expect, it } from 'vitest';

import { PAPER, STATION_POINTS } from '../route';
import { MAX_ZOOM, clampView, fitOnStage, frameStations, keepVisible, markScale, pan, startingView, viewBox, wholeSheet, zoomAt } from '../view';

describe('the map view', () => {
  it('shows the whole sheet at zoom 1', () => {
    expect(viewBox(wholeSheet())).toEqual({ x: 0, y: 0, w: PAPER.width, h: PAPER.height });
  });

  it('never shows beyond the paper', () => {
    for (const view of [{ cx: -500, cy: -500, zoom: 3 }, { cx: 9000, cy: 9000, zoom: 3 }, { cx: 900, cy: 380, zoom: 0.2 }, { cx: 900, cy: 380, zoom: 99 }]) {
      const box = viewBox(clampView(view));
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.w).toBeLessThanOrEqual(PAPER.width + 1e-9);
      expect(box.y + box.h).toBeLessThanOrEqual(PAPER.height + 1e-9);
    }
    expect(clampView({ cx: 0, cy: 0, zoom: 99 }).zoom).toBe(MAX_ZOOM);
  });

  it('zooms around a point and keeps it where it was on screen', () => {
    const view = { cx: 900, cy: 380, zoom: 2 };
    const at = { x: 1200, y: 300 };
    const before = viewBox(view);
    const after = viewBox(zoomAt(view, 1.5, at));
    expect((at.x - before.x) / before.w).toBeCloseTo((at.x - after.x) / after.w, 6);
    expect((at.y - before.y) / before.h).toBeCloseTo((at.y - after.y) / after.h, 6);
    expect(zoomAt(wholeSheet(), 0.5, at)).toEqual(wholeSheet());
  });

  it('drags, and stops at the edge', () => {
    const view = { cx: 900, cy: 380, zoom: 3 };
    expect(pan(view, 100, 0).cx).toBe(1000);
    expect(viewBox(pan(view, 99999, 99999)).x + viewBox(view).w).toBeCloseTo(PAPER.width);
  });

  it('grows the stamps less than the map as it zooms in', () => {
    expect(markScale(1)).toBe(1);
    expect(markScale(4)).toBeLessThan(1);
    expect(markScale(4)).toBeGreaterThan(1 / 4);
  });

  it('frames a stretch of the road with room around it', () => {
    const view = frameStations(0, 8);
    const box = viewBox(view);
    for (let i = 0; i <= 8; i++) {
      expect(STATION_POINTS[i].x).toBeGreaterThan(box.x);
      expect(STATION_POINTS[i].x).toBeLessThan(box.x + box.w);
      expect(STATION_POINTS[i].y).toBeGreaterThan(box.y);
      expect(STATION_POINTS[i].y).toBeLessThan(box.y + box.h);
    }
    expect(view.zoom).toBeGreaterThan(1);
    expect(frameStations(0, 54).zoom).toBeLessThan(1.3);
  });

  it('starts on the stretch walked, and on the whole road at the end', () => {
    expect(startingView(0).zoom).toBeGreaterThan(1);
    expect(startingView(54).zoom).toBeGreaterThanOrEqual(1);
    const box = viewBox(startingView(30));
    expect(STATION_POINTS[30].x).toBeGreaterThan(box.x);
    expect(STATION_POINTS[30].x).toBeLessThan(box.x + box.w);
  });

  it('slides just enough to keep a point in sight', () => {
    const view = { cx: 400, cy: 380, zoom: 3 };
    expect(keepVisible(view, { x: 400, y: 380 })).toBe(view);
    const moved = keepVisible(view, { x: 1200, y: 380 });
    const box = viewBox(moved);
    expect(1200).toBeLessThanOrEqual(box.x + box.w);
    expect(moved.zoom).toBe(3);
  });

  it('takes the shape of a tall or wide stage without leaving the paper', () => {
    const view = { cx: 900, cy: 380, zoom: 3 };
    for (const aspect of [1, 4]) {
      const box = viewBox(view, aspect);
      expect(box.w / box.h).toBeCloseTo(aspect);
      expect(box.w).toBeGreaterThanOrEqual(viewBox(view).w - 1e-9);
      expect(box.h).toBeGreaterThanOrEqual(viewBox(view).h - 1e-9);
    }
    // The whole road stays whole: the spare side of the stage is left empty, split evenly.
    const whole = viewBox(wholeSheet(), 1);
    expect([whole.w, whole.h]).toEqual([PAPER.width, PAPER.height]);
    const fit = fitOnStage(whole, 900, 900);
    expect(fit.scale).toBeCloseTo(900 / PAPER.width);
    expect(fit.left).toBeCloseTo(0);
    expect(fit.top).toBeCloseTo((900 - PAPER.height * fit.scale) / 2);
  });
});
