import { strokeDurationMs, strokeFractions, timelineDurationMs } from '../strokeTimeline';

describe('stroke timeline', () => {
  const lengths = [20, 40];

  it('sums stroke durations and the pauses between them', () => {
    expect(timelineDurationMs([])).toBe(0);
    expect(timelineDurationMs(lengths)).toBe(strokeDurationMs(20) + 140 + strokeDurationMs(40));
  });

  it('draws strokes one after another', () => {
    expect(strokeFractions(lengths, 0)).toEqual([0, 0]);
    const midFirst = strokeFractions(lengths, strokeDurationMs(20) / 2);
    expect(midFirst[0]).toBeCloseTo(0.5);
    expect(midFirst[1]).toBe(0);
    expect(strokeFractions(lengths, strokeDurationMs(20) + 70)).toEqual([1, 0]);
    expect(strokeFractions(lengths, timelineDurationMs(lengths))).toEqual([1, 1]);
  });

  it('eases in and out within a stroke', () => {
    const quarter = strokeFractions([20], strokeDurationMs(20) / 4)[0];
    expect(quarter).toBeLessThan(0.25);
    const threeQuarters = strokeFractions([20], (strokeDurationMs(20) * 3) / 4)[0];
    expect(threeQuarters).toBeGreaterThan(0.75);
  });
});
