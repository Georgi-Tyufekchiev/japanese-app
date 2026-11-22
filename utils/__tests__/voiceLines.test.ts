import { encodeWav } from '../voice';
import {
  levelFromDb,
  lineEnd,
  loudnessEnvelope,
  loudnessPath,
  MODEL_HEADROOM,
  recordSecondsFor,
  voiceLinesLabel,
  voiceSpan,
  wavLoudness,
} from '../voiceLines';

const RATE = 16000;

/** Pieces of [seconds, amplitude]: a 220 Hz tone at that amplitude, 0 for near silence. */
function voice(parts: readonly [number, number][]): Int16Array {
  const total = parts.reduce((n, [s]) => n + Math.round(s * RATE), 0);
  const out = new Int16Array(total);
  let at = 0;
  for (const [s, amp] of parts) {
    const length = Math.round(s * RATE);
    for (let i = 0; i < length; i += 1) {
      out[at + i] = amp > 0 ? Math.round(amp * Math.sin((2 * Math.PI * 220 * (at + i)) / RATE)) : ((at + i) % 7) - 3;
    }
    at += length;
  }
  return out;
}

describe('loudnessEnvelope', () => {
  it('gives one value per step, loudest at 1 and silence at 0', () => {
    const env = loudnessEnvelope(voice([[0.2, 0], [0.4, 8000], [0.2, 0]]), RATE);
    expect(env.stepMs).toBe(20);
    expect(env.durationMs).toBe(800);
    expect(env.values).toHaveLength(40);
    expect(Math.max(...env.values)).toBeCloseTo(1, 1);
    expect(env.values[2]).toBe(0);
    expect(env.values[38]).toBe(0);
    for (const v of env.values) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('is relative to the voice, so a quiet take draws like a loud one', () => {
    const loud = loudnessEnvelope(voice([[0.3, 16000], [0.3, 4000]]), RATE);
    const quiet = loudnessEnvelope(voice([[0.3, 1600], [0.3, 400]]), RATE);
    expect(quiet.values).toEqual(loud.values);
  });

  it('shows a gap (っ) as a dip between two sounds', () => {
    const env = loudnessEnvelope(voice([[0.2, 8000], [0.12, 0], [0.2, 8000]]), RATE);
    const middle = env.values[Math.round(0.26 / 0.02)];
    expect(middle).toBeLessThan(0.2);
    expect(env.values[5]).toBeGreaterThan(0.9);
    expect(env.values[env.values.length - 5]).toBeGreaterThan(0.9);
  });
});

describe('wavLoudness', () => {
  it('leaves out the silence at both ends', () => {
    const env = wavLoudness(encodeWav(voice([[0.8, 0], [0.5, 8000], [0.8, 0]]), RATE))!;
    expect(env.durationMs).toBeGreaterThanOrEqual(500);
    expect(env.durationMs).toBeLessThan(800);
  });

  it('is null when nothing was said', () => {
    expect(wavLoudness(encodeWav(voice([[1, 0]]), RATE))).toBeNull();
  });
});

describe('the shared time axis', () => {
  it('gives the model headroom, and grows for a longer answer', () => {
    expect(voiceSpan(1000, null)).toBe(1000 * MODEL_HEADROOM);
    expect(voiceSpan(1000, 1100)).toBe(1000 * MODEL_HEADROOM);
    expect(voiceSpan(1000, 2000)).toBe(2000);
    expect(voiceSpan(null, null)).toBe(800);
    expect(voiceSpan(200, null)).toBe(800);
  });

  it('places the end of a line on the width', () => {
    expect(lineEnd(1000, 1250, 250)).toBe(200);
    expect(lineEnd(3000, 1250, 250)).toBe(250);
    expect(lineEnd(1000, 0, 250)).toBe(0);
  });
});

describe('loudnessPath', () => {
  it('runs left to right from the baseline, the loudest point at the top', () => {
    const path = loudnessPath({ values: [0, 1, 0.5, 0], stepMs: 250 }, { width: 100, height: 40, spanMs: 1000 });
    expect(path).toBe('M0,39 L12.5,39 L37.5,1 L62.5,20 L87.5,39');
  });

  it('is empty without values or a width', () => {
    expect(loudnessPath({ values: [], stepMs: 20 }, { width: 100, height: 40, spanMs: 1000 })).toBe('');
    expect(loudnessPath({ values: [1], stepMs: 20 }, { width: 0, height: 40, spanMs: 1000 })).toBe('');
  });

  it('never runs past the width', () => {
    const path = loudnessPath({ values: [1, 1, 1], stepMs: 1000 }, { width: 100, height: 40, spanMs: 1000 });
    expect(path.split(' L').map((p) => Number(p.replace(/^M/, '').split(',')[0]))).toEqual([0, 50, 100, 100]);
  });
});

describe('levelFromDb', () => {
  it('maps the microphone from a quiet room to a clear voice', () => {
    expect(levelFromDb(-80)).toBe(0);
    expect(levelFromDb(-35)).toBeCloseTo(0.5);
    expect(levelFromDb(-5)).toBe(1);
    expect(levelFromDb(Number.NaN)).toBe(0);
  });
});

describe('recordSecondsFor', () => {
  it('gives twice the model and a margin, between 5 and 15 s', () => {
    expect(recordSecondsFor(600)).toBe(5);
    expect(recordSecondsFor(3000)).toBe(9);
    expect(recordSecondsFor(20000)).toBe(15);
    expect(recordSecondsFor(null)).toBe(8);
  });
});

describe('voiceLinesLabel', () => {
  it('says both lengths for VoiceOver', () => {
    expect(voiceLinesLabel(1200, 1400)).toBe('Your line: 1.4 seconds; the model: 1.2');
    expect(voiceLinesLabel(1200, null)).toBe('The model: 1.2 seconds');
    expect(voiceLinesLabel(null, 900)).toBe('Your line: 0.9 seconds');
    expect(voiceLinesLabel(null, null)).toBe('No lines yet');
  });
});
