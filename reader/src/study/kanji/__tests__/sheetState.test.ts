import { describe, expect, it } from 'vitest';

import { cellAt, sheetLayout, toCellStroke } from '@/utils/practiceSheet';

import type { InkStroke } from '../../../ink/pen';
import { addStroke, EMPTY_SHEET, undoStroke } from '../sheetState';

const stroke = (x: number): InkStroke => ({ points: [[x, 1]], widths: [3.6] });

describe('practice sheet state', () => {
  it('keeps strokes in the square they went into and undoes the newest first', () => {
    let s = addStroke(EMPTY_SHEET, 4, stroke(1));
    s = addStroke(s, 0, stroke(2));
    s = addStroke(s, 4, stroke(3));
    expect(s.cells[4]).toHaveLength(2);
    s = undoStroke(s);
    expect(s.cells[4]).toHaveLength(1);
    expect(s.cells[0]).toHaveLength(1);
    s = undoStroke(undoStroke(s));
    expect(s.history).toEqual([]);
    expect(undoStroke(s)).toBe(s);
  });

  it('sends a stroke to the square it starts in, in that square’s own box', () => {
    const layout = sheetLayout(640, 640);
    const [x, y] = [layout.cell * 1.5 + 10, layout.cell * 0.5];
    const index = cellAt([x, y], layout);
    expect(index).toBe(1);
    const [[cx, cy]] = toCellStroke([[x, y]], index, layout);
    expect(cx).toBeGreaterThan(0);
    expect(cx).toBeLessThanOrEqual(109);
    expect(cy).toBeCloseTo(54.5, 0);
  });
});
