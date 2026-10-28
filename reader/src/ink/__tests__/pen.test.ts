import { describe, expect, it } from 'vitest';

import { smoothPath } from '@/utils/ink';

import { INK_WIDTH, inkWidth, startsStroke, strokeSegments } from '../pen';

describe('pen input', () => {
  it('lets the pen always draw, and the mouse only until the pen has been used', () => {
    expect(startsStroke('pen', false)).toBe(true);
    expect(startsStroke('pen', true)).toBe(true);
    expect(startsStroke('mouse', false)).toBe(true);
    expect(startsStroke('mouse', true)).toBe(false);
    expect(startsStroke('touch', true)).toBe(false);
  });

  it('shapes only pen strokes by pressure', () => {
    expect(inkWidth('mouse', 0.5)).toBe(INK_WIDTH);
    expect(inkWidth('pen', 0)).toBe(INK_WIDTH);
    expect(inkWidth('pen', 1)).toBeGreaterThan(inkWidth('pen', 0.2));
  });

  it('draws an even stroke as one smoothed path, and a pressed one piece by piece', () => {
    const points: [number, number][] = [
      [10, 10],
      [20, 12],
      [30, 18],
      [40, 30],
    ];
    expect(strokeSegments({ points, widths: points.map(() => INK_WIDTH) })).toEqual([
      { d: smoothPath(points), width: INK_WIDTH },
    ]);
    const pressed = strokeSegments({ points, widths: [2, 3, 4, 5] });
    expect(pressed).toHaveLength(3);
    expect(pressed.map((s) => s.width)).toEqual([2, 3, 4]);
    expect(pressed[0].d.startsWith('M10,10')).toBe(true);
    expect(pressed[2].d.endsWith('40,30')).toBe(true);
  });
});
