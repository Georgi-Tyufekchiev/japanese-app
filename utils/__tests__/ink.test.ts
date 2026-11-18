import { appendPoint, isRestingTouch, pencilModeDecision, polylineLength, shouldYieldToNewTouch, smoothPath } from '../ink';
import type { Point } from '../strokeLabels';

describe('appendPoint', () => {
  it('drops jitter closer than the minimum distance', () => {
    const points: Point[] = [[10, 10]];
    expect(appendPoint(points, [10.2, 10.2])).toBe(points);
    expect(appendPoint(points, [12, 10])).toEqual([
      [10, 10],
      [12, 10],
    ]);
  });
});

describe('smoothPath', () => {
  it('draws a dot for a single point', () => {
    expect(smoothPath([[5, 6]])).toBe('M5,6l0.01,0');
  });

  it('draws a line for two points', () => {
    expect(smoothPath([
      [0, 0],
      [10, 0],
    ])).toBe('M0,0L10,0');
  });

  it('curves through midpoints and ends on the last point', () => {
    expect(
      smoothPath([
        [0, 0],
        [10, 0],
        [10, 10],
        [20, 10],
      ]),
    ).toBe('M0,0Q10,0 10,5Q10,10 15,10L20,10');
  });

  it('is empty without points', () => {
    expect(smoothPath([])).toBe('');
  });
});

describe('palm guard', () => {
  const still: Point[] = [
    [50, 50],
    [50.5, 50.4],
  ];
  const moving: Point[] = [
    [20, 20],
    [30, 20],
  ];

  it('lets a new touch take over from a stroke that has barely moved', () => {
    expect(shouldYieldToNewTouch(still)).toBe(true);
    expect(shouldYieldToNewTouch(moving)).toBe(false);
  });

  it('treats a long, motionless hold as a palm but keeps quick dots', () => {
    expect(isRestingTouch(still, 800)).toBe(true);
    expect(isRestingTouch(still, 120)).toBe(false);
    expect(isRestingTouch(moving, 800)).toBe(false);
    expect(polylineLength(moving)).toBe(10);
  });
});

describe('pencilModeDecision', () => {
  it('lets Apple Pencil draw and, once it has been used, ignores fingers', () => {
    expect(pencilModeDecision('pencil', false)).toBe('draw');
    expect(pencilModeDecision('finger', true)).toBe('ignore');
  });

  it('falls back to the timing guard before the Pencil is used and without the native module', () => {
    expect(pencilModeDecision('finger', false)).toBe('guard');
    expect(pencilModeDecision(null, true)).toBe('guard');
  });
});
