import { describe, expect, it } from 'vitest';

import { stretchChannels } from '../stretch';
import { CLIP_SPEEDS, nextClipSpeed, readClipSpeed } from '../speed';

const RATE = 16_000;

function tone(hz: number, seconds: number): Float32Array {
  const out = new Float32Array(Math.round(RATE * seconds));
  for (let i = 0; i < out.length; i++) out[i] = 0.5 * Math.sin((2 * Math.PI * hz * i) / RATE);
  return out;
}

/** The tone's frequency, from its upward zero crossings away from the fades at the ends. */
function frequency(samples: Float32Array): number {
  const from = Math.round(samples.length * 0.1);
  const to = Math.round(samples.length * 0.9);
  let crossings = 0;
  for (let i = from + 1; i < to; i++) if (samples[i - 1] < 0 && samples[i] >= 0) crossings++;
  return crossings / ((to - from) / RATE);
}

describe('a clip played slower', () => {
  it('lasts longer by the speed and keeps its pitch', () => {
    const input = tone(220, 1);
    for (const speed of [0.75, 0.5]) {
      const [out] = stretchChannels([input], speed, RATE);
      expect(out.length).toBe(Math.ceil(input.length / speed));
      expect(frequency(out)).toBeGreaterThan(210);
      expect(frequency(out)).toBeLessThan(230);
    }
  });

  it('keeps the sound as loud (the windows add up to one)', () => {
    const [out] = stretchChannels([tone(220, 1)], 0.5, RATE);
    const middle = out.slice(Math.round(out.length * 0.25), Math.round(out.length * 0.75));
    const peak = middle.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    expect(peak).toBeGreaterThan(0.4);
    expect(peak).toBeLessThan(0.6);
  });

  it('gives every channel the same length, and full speed or no sound unchanged', () => {
    const left = tone(220, 0.5);
    const right = tone(330, 0.5);
    const out = stretchChannels([left, right], 0.75, RATE);
    expect(out).toHaveLength(2);
    expect(out[0].length).toBe(out[1].length);
    expect(stretchChannels([left], 1, RATE)[0]).toEqual(left);
    expect(stretchChannels([new Float32Array(0)], 0.5, RATE)[0]).toHaveLength(0);
  });
});

describe('the speed setting', () => {
  it('reads only the speeds offered, and cycles through them', () => {
    expect(readClipSpeed(0.75)).toBe(0.75);
    expect(readClipSpeed(2)).toBe(1);
    expect(readClipSpeed('0.5')).toBe(1);
    expect(CLIP_SPEEDS.map(nextClipSpeed)).toEqual([0.75, 0.5, 1]);
  });
});
