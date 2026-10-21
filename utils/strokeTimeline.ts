/** Replay pacing at 1x: each stroke takes a fixed lead-in plus time proportional to its length. */
const BASE_MS = 220;
const MS_PER_UNIT = 11;
const GAP_MS = 140;

export function strokeDurationMs(length: number): number {
  return BASE_MS + length * MS_PER_UNIT;
}

/** Total replay time at 1x for strokes of the given lengths. */
export function timelineDurationMs(lengths: number[]): number {
  if (lengths.length === 0) return 0;
  return lengths.reduce((sum, length) => sum + strokeDurationMs(length), 0) + GAP_MS * (lengths.length - 1);
}

/** Smooth start and stop within a stroke, like a brush. */
function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

/**
 * How much of each stroke (0-1) is drawn `elapsedMs` into a 1x replay. Strokes draw one after another
 * with a short pause between them.
 */
export function strokeFractions(lengths: number[], elapsedMs: number): number[] {
  let start = 0;
  return lengths.map((length) => {
    const duration = strokeDurationMs(length);
    const t = (elapsedMs - start) / duration;
    start += duration + GAP_MS;
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return easeInOut(t);
  });
}
