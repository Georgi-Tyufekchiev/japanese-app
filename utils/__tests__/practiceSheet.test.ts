import {
  cellAt,
  cellOrigin,
  SHEET_GAP,
  sheetLayout,
  sheetSize,
  toCellStroke,
  traceOpacity,
} from '../practiceSheet';

describe('sheetLayout', () => {
  it('fits 3 x 3 squares as large as the area allows', () => {
    // 11" iPad in portrait: the height left under the strip and toolbar limits the squares.
    const ipad = sheetLayout(802, 900);
    expect(ipad).toEqual({ columns: 3, rows: 3, cell: 260 });
    expect(sheetSize(ipad).width).toBeLessThanOrEqual(802);
    expect(sheetSize(ipad).height).toBeLessThanOrEqual(900);
    // A wide, short area: the height limits them.
    expect(sheetLayout(1000, 400).cell).toBe(126);
  });
});

describe('cellAt / toCellStroke', () => {
  const layout = { columns: 3, rows: 2, cell: 100 };

  it('finds the square under a point, and the nearest one from a gap or outside', () => {
    expect(cellAt([50, 50], layout)).toBe(0);
    expect(cellAt([160, 150], layout)).toBe(4);
    expect(cellAt([104, 10], layout)).toBe(0); // in the gap, nearer square 0
    expect(cellAt([107, 10], layout)).toBe(1); // in the gap, nearer square 1
    expect(cellAt([-20, 999], layout)).toBe(3);
  });

  it("moves a stroke into its square's 109 box", () => {
    const [left, top] = cellOrigin(4, layout);
    expect([left, top]).toEqual([100 + SHEET_GAP, 100 + SHEET_GAP]);
    const stroke = toCellStroke([[left, top], [left + 50, top + 100], [left + 200, top]], 4, layout);
    [[0, 0], [54.5, 109], [109, 0]].forEach(([x, y], i) => {
      expect(stroke[i][0]).toBeCloseTo(x);
      expect(stroke[i][1]).toBeCloseTo(y);
    });
  });
});

describe('traceOpacity', () => {
  it('fades along the tracing squares and leaves the rest empty', () => {
    const fades = [0, 1, 2].map((i) => traceOpacity(i, 3));
    expect(fades[0]).toBeGreaterThan(fades[1]);
    expect(fades[1]).toBeGreaterThan(fades[2]);
    expect(fades[2]).toBeGreaterThan(0);
    expect(traceOpacity(3, 3)).toBe(0);
    expect(traceOpacity(0, 1)).toBeGreaterThan(0);
  });
});
