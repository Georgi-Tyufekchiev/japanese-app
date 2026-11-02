/**
 * How well the scheduler's predictions match what the learner really remembered: for each review, the chance FSRS
 * gave of recalling (its retrievability just before the review) against whether the review was remembered. Pure;
 * services/db/stats.ts replays the log to make the points. A schedule with good parameters has each bin's actual
 * rate close to its predicted rate (the points near the diagonal).
 */
export interface CalibrationPoint {
  /** FSRS's retrievability before the review, 0-1. */
  predicted: number;
  remembered: boolean;
}

export interface CalibrationBin {
  /** The bin covers predicted chances from `low` up to (not including) `high`; the last one includes 1. */
  low: number;
  high: number;
  count: number;
  /** Mean predicted chance in the bin, and the share really remembered. */
  predicted: number;
  actual: number;
}

export interface Calibration {
  counted: number;
  /** Mean predicted chance and the share really remembered, over all reviews counted. */
  predicted: number | null;
  actual: number | null;
  /** The optimizer's measures: log loss, and RMSE over the bins (weighted by their size, as Anki reports it). */
  logLoss: number | null;
  rmse: number | null;
  /** Bins with at least `CALIBRATION_BIN_MIN` reviews. */
  bins: CalibrationBin[];
}

export const CALIBRATION_BINS = 10;
/** A bin is shown (and drawn) once this many reviews fall in it. */
export const CALIBRATION_BIN_MIN = 20;

const EPSILON = 1e-6;

export function summarizeCalibration(points: readonly CalibrationPoint[]): Calibration {
  const counted = points.length;
  if (counted === 0) return { counted, predicted: null, actual: null, logLoss: null, rmse: null, bins: [] };
  const sums = Array.from({ length: CALIBRATION_BINS }, () => ({ count: 0, predicted: 0, remembered: 0 }));
  let loss = 0;
  let predicted = 0;
  let remembered = 0;
  for (const point of points) {
    const p = Math.min(1 - EPSILON, Math.max(EPSILON, point.predicted));
    loss -= point.remembered ? Math.log(p) : Math.log(1 - p);
    predicted += point.predicted;
    if (point.remembered) remembered += 1;
    const bin = sums[Math.min(CALIBRATION_BINS - 1, Math.max(0, Math.floor(point.predicted * CALIBRATION_BINS)))];
    bin.count += 1;
    bin.predicted += point.predicted;
    if (point.remembered) bin.remembered += 1;
  }
  let squares = 0;
  const bins: CalibrationBin[] = [];
  sums.forEach((bin, i) => {
    if (bin.count === 0) return;
    const mean = bin.predicted / bin.count;
    const actual = bin.remembered / bin.count;
    squares += bin.count * (mean - actual) ** 2;
    if (bin.count >= CALIBRATION_BIN_MIN) {
      bins.push({ low: i / CALIBRATION_BINS, high: (i + 1) / CALIBRATION_BINS, count: bin.count, predicted: mean, actual });
    }
  });
  return {
    counted,
    predicted: predicted / counted,
    actual: remembered / counted,
    logLoss: loss / counted,
    rmse: Math.sqrt(squares / counted),
    bins,
  };
}

/**
 * What the calibration says in a sentence the learner can act on, or null while there is too little to say:
 * the schedule is asking for about the retention it claims, or it is off by enough to matter (5 points).
 */
export function calibrationVerdict(calibration: Calibration, minimum: number): 'close' | 'optimistic' | 'cautious' | null {
  if (calibration.counted < minimum || calibration.predicted === null || calibration.actual === null) return null;
  const gap = calibration.actual - calibration.predicted;
  if (Math.abs(gap) < 0.05) return 'close';
  return gap < 0 ? 'optimistic' : 'cautious';
}
