import { describe, expect, it } from 'vitest';

import { clipGain, MAX_PEAK, TARGET_RMS } from '../level';

function tone(amplitude: number, length = 16_000): Float32Array {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = amplitude * Math.sin((2 * Math.PI * 220 * i) / 16_000);
  return out;
}

const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);

describe('a clip’s level', () => {
  it('brings a loud clip down to the one level', () => {
    const loud = tone(0.9);
    expect(rms(loud) * clipGain([loud])).toBeCloseTo(TARGET_RMS, 2);
  });

  it('does not count the quiet around the line', () => {
    const line = tone(0.4, 8000);
    const withPauses = new Float32Array(16_000);
    withPauses.set(line, 4000);
    expect(clipGain([withPauses])).toBeCloseTo(clipGain([line]), 1);
  });

  it('never lifts a peak past the cap, and leaves silence alone', () => {
    const quiet = tone(0.01);
    quiet[100] = 0.4;
    expect(0.4 * clipGain([quiet])).toBeLessThanOrEqual(MAX_PEAK + 1e-6);
    expect(clipGain([new Float32Array(1000)])).toBe(1);
    expect(clipGain([new Float32Array(0)])).toBe(1);
  });
});
