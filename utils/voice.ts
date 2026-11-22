/**
 * Shared voice pieces (docs/speaking.md 7, V1), the pure part: which recognition engine to use, and a recording's
 * silence trimmed at both ends (3.2) so it can be played next to the model's voice. The phone side is
 * `services/voice.ts`.
 */

/** `transcriber`: SpeechTranscriber (iOS 26); `legacy`: SFSpeechRecognizer with on-device recognition only. */
export type RecognitionEngine = 'transcriber' | 'legacy';

/**
 * The engine to use: SFSpeechRecognizer where it has on-device Japanese (it starts listening at once), else
 * SpeechTranscriber (also when the build can't tell).
 */
export function chooseEngine(legacyOnDevice: boolean | null): RecognitionEngine {
  return legacyOnDevice === true ? 'legacy' : 'transcriber';
}

// ── Silence at both ends ─────────────────────────────────────────────────────────────────────────────────────────

export interface SilenceOptions {
  /** Loudness (RMS, dBFS) above which a window counts as voice; the native silence stop uses -42. */
  thresholdDb?: number;
  /** The window the loudness is measured over. */
  windowMs?: number;
  /** Voice must last this long to count, so a click or a breath doesn't. */
  minVoiceMs?: number;
  /** Kept before and after the voice, so a soft first or last sound isn't cut. */
  keepMs?: number;
}

const SILENCE_DEFAULTS: Required<SilenceOptions> = { thresholdDb: -42, windowMs: 20, minVoiceMs: 60, keepMs: 120 };

/**
 * Where the voice in 16-bit samples starts and ends, as sample indexes [start, end), with `keepMs` of margin; null
 * when nothing is loud enough for long enough.
 */
export function voiceBounds(samples: ArrayLike<number>, sampleRate: number, options: SilenceOptions = {}): { start: number; end: number } | null {
  const { thresholdDb, windowMs, minVoiceMs, keepMs } = { ...SILENCE_DEFAULTS, ...options };
  const window = Math.max(1, Math.round((sampleRate * windowMs) / 1000));
  const needed = Math.max(1, Math.ceil(minVoiceMs / windowMs));
  const threshold = 32768 * Math.pow(10, thresholdDb / 20);
  const windows = Math.ceil(samples.length / window);
  const loud: boolean[] = [];
  for (let w = 0; w < windows; w += 1) {
    const from = w * window;
    const to = Math.min(samples.length, from + window);
    let sum = 0;
    for (let i = from; i < to; i += 1) sum += samples[i] * samples[i];
    loud.push(Math.sqrt(sum / (to - from)) > threshold);
  }
  // The first and last runs of loud windows long enough to be voice.
  let first = -1;
  let last = -1;
  let run = 0;
  for (let w = 0; w < windows; w += 1) {
    run = loud[w] ? run + 1 : 0;
    if (run === needed) {
      if (first < 0) first = w - needed + 1;
    }
    if (run >= needed) last = w;
  }
  if (first < 0) return null;
  const keep = Math.round((sampleRate * keepMs) / 1000);
  return { start: Math.max(0, first * window - keep), end: Math.min(samples.length, (last + 1) * window + keep) };
}

/** The samples without the silence before and after the voice (unchanged when no voice is found). */
export function trimSilence(samples: Int16Array, sampleRate: number, options: SilenceOptions = {}): Int16Array {
  const bounds = voiceBounds(samples, sampleRate, options);
  return bounds ? samples.slice(bounds.start, bounds.end) : samples;
}

// ── WAV (mono 16-bit PCM, as modules/kanji-input writes) ─────────────────────────────────────────────────────────

const ascii = (bytes: Uint8Array, at: number) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);

/** The samples of a mono 16-bit PCM WAV; throws on any other format. */
export function parseWav(bytes: Uint8Array): { sampleRate: number; samples: Int16Array } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 12 || ascii(bytes, 0) !== 'RIFF' || ascii(bytes, 8) !== 'WAVE') throw new Error('Not a WAV file.');
  let sampleRate = 0;
  let at = 12;
  while (at + 8 <= bytes.length) {
    const id = ascii(bytes, at);
    const size = view.getUint32(at + 4, true);
    const body = at + 8;
    if (id === 'fmt ') {
      const format = view.getUint16(body, true);
      const channels = view.getUint16(body + 2, true);
      const bits = view.getUint16(body + 14, true);
      if (format !== 1 || channels !== 1 || bits !== 16) throw new Error('Only mono 16-bit PCM WAV is read.');
      sampleRate = view.getUint32(body + 4, true);
    } else if (id === 'data') {
      if (sampleRate === 0) throw new Error('WAV data before its format.');
      const length = Math.floor(Math.min(size, bytes.length - body) / 2);
      const samples = new Int16Array(length);
      for (let i = 0; i < length; i += 1) samples[i] = view.getInt16(body + i * 2, true);
      return { sampleRate, samples };
    }
    at = body + size + (size % 2);
  }
  throw new Error('WAV without data.');
}

/** A mono 16-bit PCM WAV of these samples. */
export function encodeWav(samples: Int16Array, sampleRate: number): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (at: number, value: string) => {
    for (let i = 0; i < 4; i += 1) bytes[at + i] = value.charCodeAt(i);
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // bytes per second
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) view.setInt16(44 + i * 2, samples[i], true);
  return bytes;
}

/** A recording's WAV without the silence at both ends, with its new length; null when no voice is in it. */
export function trimWav(bytes: Uint8Array, options: SilenceOptions = {}): { bytes: Uint8Array; durationMs: number } | null {
  const { sampleRate, samples } = parseWav(bytes);
  const bounds = voiceBounds(samples, sampleRate, options);
  if (!bounds) return null;
  const kept = samples.slice(bounds.start, bounds.end);
  return { bytes: encodeWav(kept, sampleRate), durationMs: Math.round((kept.length / sampleRate) * 1000) };
}
