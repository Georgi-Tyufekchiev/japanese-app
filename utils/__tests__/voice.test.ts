import { chooseEngine, encodeWav, parseWav, trimSilence, trimWav, voiceBounds } from '../voice';

const RATE = 16000;

/** Silence (a little hiss), then a tone at about -12 dBFS, then silence; lengths in seconds. */
function recording(before: number, voice: number, after: number): Int16Array {
  const out = new Int16Array(Math.round((before + voice + after) * RATE));
  const from = Math.round(before * RATE);
  const to = from + Math.round(voice * RATE);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = i >= from && i < to ? Math.round(8000 * Math.sin((2 * Math.PI * 220 * i) / RATE)) : (i % 7) - 3;
  }
  return out;
}

describe('chooseEngine', () => {
  it('takes SFSpeechRecognizer where it has on-device Japanese, else SpeechTranscriber', () => {
    expect(chooseEngine(true)).toBe('legacy');
    expect(chooseEngine(false)).toBe('transcriber');
    expect(chooseEngine(null)).toBe('transcriber');
  });
});

describe('silence at both ends', () => {
  it('cuts the 0.8 s before and after the voice, keeping a short margin', () => {
    const samples = recording(0.8, 1, 0.8);
    const bounds = voiceBounds(samples, RATE)!;
    expect(bounds.start / RATE).toBeGreaterThan(0.6);
    expect(bounds.start / RATE).toBeLessThanOrEqual(0.8);
    expect(bounds.end / RATE).toBeGreaterThanOrEqual(1.8);
    expect(bounds.end / RATE).toBeLessThan(2);
    const trimmed = trimSilence(samples, RATE);
    expect(trimmed.length / RATE).toBeGreaterThanOrEqual(1);
    expect(trimmed.length / RATE).toBeLessThan(1.3);
  });

  it('keeps the margin inside the recording when the voice starts or ends at its edge', () => {
    const samples = recording(0, 0.5, 0);
    expect(voiceBounds(samples, RATE)).toEqual({ start: 0, end: samples.length });
  });

  it('finds no voice in silence, and ignores a click', () => {
    expect(voiceBounds(recording(1, 0, 1), RATE)).toBeNull();
    const click = recording(1, 0.01, 1);
    expect(voiceBounds(click, RATE)).toBeNull();
    expect(trimSilence(click, RATE)).toBe(click);
  });
});

describe('WAV', () => {
  it('reads back what it writes', () => {
    const samples = Int16Array.from([0, 1, -1, 32767, -32768, 1234]);
    const bytes = encodeWav(samples, RATE);
    expect(bytes.length).toBe(44 + samples.length * 2);
    expect(parseWav(bytes)).toEqual({ sampleRate: RATE, samples });
  });

  it('refuses another format', () => {
    expect(() => parseWav(new Uint8Array(20))).toThrow('Not a WAV file.');
    const stereo = encodeWav(Int16Array.from([1, 2]), RATE);
    new DataView(stereo.buffer).setUint16(22, 2, true);
    expect(() => parseWav(stereo)).toThrow('Only mono 16-bit PCM WAV is read.');
  });

  it('trims a recording file, or says it holds no voice', () => {
    const trimmed = trimWav(encodeWav(recording(0.8, 1, 0.8), RATE))!;
    expect(trimmed.durationMs).toBeGreaterThanOrEqual(1000);
    expect(trimmed.durationMs).toBeLessThan(1300);
    expect(Math.abs((parseWav(trimmed.bytes).samples.length / RATE) * 1000 - trimmed.durationMs)).toBeLessThanOrEqual(1);
    expect(trimWav(encodeWav(recording(1, 0, 1), RATE))).toBeNull();
  });
});
