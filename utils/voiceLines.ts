import { parseWav, voiceBounds } from './voice';

/**
 * Say it's two lines (docs/speaking.md 5.3), the pure part: a voice's loudness over time from its WAV samples, drawn
 * as a line on a time axis the model and the learner share, so rhythm and length (long vowels, っ) can be compared.
 * With pitch tracking (4.5) the lines would become pitch. Also the live microphone level for VoiceButton's ring.
 */

export interface Loudness {
  /** One value per `stepMs`, 0 (silence) to 1 (the voice's loudest moment). */
  values: number[];
  stepMs: number;
  durationMs: number;
}

export interface LoudnessOptions {
  /** The window each value is measured over. */
  stepMs?: number;
  /** How far below the loudest window the line reaches the baseline. */
  rangeDb?: number;
}

const LOUDNESS_DEFAULTS: Required<LoudnessOptions> = { stepMs: 20, rangeDb: 36 };

const decibels = (rms: number) => 20 * Math.log10(Math.max(rms, 1e-7) / 32768);

/**
 * The loudness of 16-bit samples over time, relative to their loudest window (so a quiet recording and the voice's
 * rendering draw alike), lightly smoothed.
 */
export function loudnessEnvelope(samples: ArrayLike<number>, sampleRate: number, options: LoudnessOptions = {}): Loudness {
  const { stepMs, rangeDb } = { ...LOUDNESS_DEFAULTS, ...options };
  const window = Math.max(1, Math.round((sampleRate * stepMs) / 1000));
  const db: number[] = [];
  for (let from = 0; from < samples.length; from += window) {
    const to = Math.min(samples.length, from + window);
    let sum = 0;
    for (let i = from; i < to; i += 1) sum += samples[i] * samples[i];
    db.push(decibels(Math.sqrt(sum / (to - from))));
  }
  const peak = db.length > 0 ? Math.max(...db) : 0;
  const raw = db.map((d) => Math.max(0, Math.min(1, (d - (peak - rangeDb)) / rangeDb)));
  const values = raw.map((v, i) => {
    const before = raw[i - 1] ?? v;
    const after = raw[i + 1] ?? v;
    return Math.round(((before + 2 * v + after) / 4) * 1000) / 1000;
  });
  return { values, stepMs, durationMs: Math.round((samples.length / sampleRate) * 1000) };
}

/** A WAV's loudness line without the silence at both ends (`voiceBounds`); null when no voice is in it. */
export function wavLoudness(bytes: Uint8Array, options: LoudnessOptions = {}): Loudness | null {
  const { sampleRate, samples } = parseWav(bytes);
  const bounds = voiceBounds(samples, sampleRate);
  if (!bounds) return null;
  return loudnessEnvelope(samples.subarray(bounds.start, bounds.end), sampleRate, options);
}

/** The model's line takes this share of the width before the learner speaks, so a slightly longer answer still fits. */
export const MODEL_HEADROOM = 1.25;
/** The shortest time axis, so a one-syllable word isn't stretched across the sheet. */
const MIN_SPAN_MS = 800;

/** The time the lines' width stands for: the model with headroom, or the learner when longer. */
export function voiceSpan(modelMs: number | null, mineMs: number | null): number {
  return Math.max(MIN_SPAN_MS, (modelMs ?? 0) * MODEL_HEADROOM, mineMs ?? 0);
}

/** Where a line of `durationMs` ends on a width standing for `spanMs`. */
export function lineEnd(durationMs: number, spanMs: number, width: number): number {
  return spanMs > 0 ? Math.min(width, (durationMs / spanMs) * width) : 0;
}

/**
 * The SVG path of a loudness line: left to right over `spanMs`, silence on the baseline, the loudest moment at the
 * top; `inset` keeps the stroke inside the box. Empty for no values.
 */
export function loudnessPath(
  loudness: Pick<Loudness, 'values' | 'stepMs'>,
  { width, height, spanMs, inset = 1 }: { width: number; height: number; spanMs: number; inset?: number },
): string {
  const { values, stepMs } = loudness;
  if (values.length === 0 || width <= 0 || spanMs <= 0) return '';
  const usable = Math.max(0, height - 2 * inset);
  const round = (n: number) => Math.round(n * 10) / 10;
  const points = values.map((v, i) => {
    const x = Math.min(width, ((i + 0.5) * stepMs * width) / spanMs);
    const y = inset + (1 - v) * usable;
    return `${round(x)},${round(y)}`;
  });
  // From the baseline at the start, so the line begins on the paper rather than in the air.
  return `M0,${round(inset + usable)} L${points.join(' L')}`;
}

/** Microphone loudness (dBFS) as the ring's level: 0 at a quiet room, 1 at a clear voice close to the phone. */
const QUIET_DB = -55;
const LOUD_DB = -15;

export function levelFromDb(db: number): number {
  if (!Number.isFinite(db)) return 0;
  return Math.max(0, Math.min(1, (db - QUIET_DB) / (LOUD_DB - QUIET_DB)));
}

/** How long to record at most: twice the model and a margin, between 5 and 15 s (silence ends it sooner). */
export function recordSecondsFor(modelMs: number | null): number {
  if (modelMs === null) return 8;
  return Math.max(5, Math.min(15, Math.ceil((modelMs * 2) / 1000) + 3));
}

const seconds = (ms: number) => (ms / 1000).toFixed(1);

/** The lines' text label for VoiceOver (docs/speaking.md 5.8): "Your line: 1.4 seconds; the model: 1.2". */
export function voiceLinesLabel(modelMs: number | null, mineMs: number | null): string {
  if (mineMs !== null && modelMs !== null) return `Your line: ${seconds(mineMs)} seconds; the model: ${seconds(modelMs)}`;
  if (mineMs !== null) return `Your line: ${seconds(mineMs)} seconds`;
  if (modelMs !== null) return `The model: ${seconds(modelMs)} seconds`;
  return 'No lines yet';
}
