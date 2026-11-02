import { calibrationVerdict, CALIBRATION_BIN_MIN, summarizeCalibration, type CalibrationPoint } from '../calibration';

const points = (predicted: number, count: number, remembered: number): CalibrationPoint[] =>
  Array.from({ length: count }, (_, i) => ({ predicted, remembered: i < remembered }));

describe('summarizeCalibration', () => {
  it('says nothing with no reviews', () => {
    expect(summarizeCalibration([])).toEqual({ counted: 0, predicted: null, actual: null, logLoss: null, rmse: null, bins: [] });
  });

  it('is perfect when each bin is remembered as often as predicted', () => {
    const result = summarizeCalibration([...points(0.85, 100, 85), ...points(0.95, 100, 95)]);
    expect(result.counted).toBe(200);
    expect(result.rmse).toBeCloseTo(0, 10);
    expect(result.predicted).toBeCloseTo(0.9, 10);
    expect(result.actual).toBeCloseTo(0.9, 10);
    expect(result.bins.map((b) => [b.low, b.high, b.count])).toEqual([
      [0.8, 0.9, 100],
      [0.9, 1, 100],
    ]);
  });

  it('measures the gap when the schedule is too hopeful', () => {
    const result = summarizeCalibration(points(0.9, 100, 80));
    expect(result.rmse).toBeCloseTo(0.1, 10);
    expect(result.logLoss).toBeCloseTo(-(0.8 * Math.log(0.9) + 0.2 * Math.log(0.1)), 10);
  });

  it('keeps small bins out of the chart but in the totals, and puts a prediction of 1 in the last bin', () => {
    const result = summarizeCalibration([...points(0.55, CALIBRATION_BIN_MIN - 1, 10), ...points(1, 30, 30)]);
    expect(result.bins).toHaveLength(1);
    expect(result.bins[0]).toMatchObject({ low: 0.9, high: 1, count: 30 });
    expect(result.counted).toBe(CALIBRATION_BIN_MIN + 29);
    expect(Number.isFinite(result.logLoss)).toBe(true);
  });
});

describe('calibrationVerdict', () => {
  const calibration = (predicted: number, actual: number, counted = 200) =>
    ({ counted, predicted, actual, logLoss: 0, rmse: 0, bins: [] });

  it('needs enough reviews', () => {
    expect(calibrationVerdict(calibration(0.9, 0.7, 50), 100)).toBeNull();
  });

  it('calls a gap of five points or more', () => {
    expect(calibrationVerdict(calibration(0.9, 0.88), 100)).toBe('close');
    expect(calibrationVerdict(calibration(0.9, 0.8), 100)).toBe('optimistic');
    expect(calibrationVerdict(calibration(0.9, 0.97), 100)).toBe('cautious');
  });
});
