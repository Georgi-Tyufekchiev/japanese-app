import { requireOptionalNativeModule } from 'expo';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { File } from 'expo-file-system';

import { chooseEngine, trimWav, type RecognitionEngine } from '@/utils/voice';
import { levelFromDb, wavLoudness, type Loudness } from '@/utils/voiceLines';
import type { Heard, HeardMatch, VoiceTarget } from '@/utils/voiceMatch';

import { matchHeardWord } from './db/voiceMatch';
import { nativeMissing, settleNative, type NativeResult, type SpeechFailure } from './nativeInput';

export type { RecognitionEngine, SpeechFailure };

/**
 * The voice (docs/speaking.md 7, V1): recording and playing back the learner, on-device recognition, the
 * permissions, and which engine to use. Native code (modules/kanji-input) only collects the audio; matching and
 * trimming are TypeScript (utils/voiceMatch.ts, utils/voice.ts). Without the native module (tests, Expo Go, builds
 * before 2.16.0) nothing is available and every call fails with `noModule`.
 */

/** The voice side of modules/kanji-input; each call gives a result or { error, message }. */
interface VoiceModule {
  // legacyOnDevice from 2.16.3.
  deviceInfo?(): { model: string; system: string; legacyOnDevice?: boolean };
  requestMicrophone?(): Promise<boolean>;
  recordSamples?(maxSeconds: number): Promise<NativeResult<Omit<Recording, 'ok'>>>;
  renderSpeech?(text: string, voice: string | null, rate: number): Promise<NativeResult<{ uri: string }>>;
  requestSpeechRecognition?(): Promise<boolean>;
  recognizeSpeech?(maxSeconds: number, engine: RecognitionEngine): Promise<NativeResult<Omit<Recognition, 'ok'>>>;
  // 2.16.3: the engine's slow setup ahead of the first tap.
  prepareRecognition?(engine: RecognitionEngine): Promise<NativeResult<{ ready: true; ms: number }>>;
  // V2 (docs/speaking.md 7): tap to stop, and the microphone's loudness while listening.
  stopListening?(): Promise<boolean>;
  addListener?(event: 'onVoiceLevel', listener: (event: { db: number }) => void): { remove(): void };
}

const native = requireOptionalNativeModule<VoiceModule>('KanjiInput');

export interface Recording {
  ok: true;
  /** A mono 16 kHz 16-bit WAV in Caches (file://). */
  uri: string;
  durationMs: number;
  sampleRate: number;
  /** Whether anything above the silence threshold was heard. */
  heardSpeech: boolean;
  /** `tap`: `stopListening` (from V2). */
  stoppedBy: 'silence' | 'time' | 'cancelled' | 'tap';
}

export interface Recognition extends Heard {
  ok: true;
  engine: RecognitionEngine;
  transcript: string;
  alternatives: string[];
  /** From the end of listening to the answer. */
  ms: number;
  /** From the call until the microphone was running (absent before 2.16.3). */
  startMs?: number;
}

// ── Availability, device and engine ──────────────────────────────────────────────────────────────────────────────

export interface VoiceAvailability {
  /** Recording and playing back the learner. */
  record: boolean;
  /** On-device recognition. */
  recognize: boolean;
}

/** What this build can do; both false without the native module. */
export function voiceAvailability(): VoiceAvailability {
  return { record: typeof native?.recordSamples === 'function', recognize: typeof native?.recognizeSpeech === 'function' };
}

/** Whether this build has the speaking test's native side (the Settings row shows only then). */
export const hasSpeakingTest = voiceAvailability().record;

/** "iPhone18,2 · iOS 26.1", or null without the module. */
export function deviceDescription(): string | null {
  try {
    const info = native?.deviceInfo?.();
    return info ? `${info.model} · iOS ${info.system}` : null;
  } catch {
    return null;
  }
}

/** Whether SFSpeechRecognizer has on-device Japanese here; null when the build can't tell. */
export function legacyOnDevice(): boolean | null {
  try {
    const value = native?.deviceInfo?.().legacyOnDevice;
    return typeof value === 'boolean' ? value : null;
  } catch {
    return null;
  }
}

/** The engine for this device (`chooseEngine`): SFSpeechRecognizer where it has on-device Japanese, else the transcriber. */
export function deviceEngine(): RecognitionEngine {
  return chooseEngine(legacyOnDevice());
}

// ── Permissions (asked on the first tap, never at launch) ────────────────────────────────────────────────────────

export async function requestMicrophone(): Promise<boolean> {
  return native?.requestMicrophone ? native.requestMicrophone().catch(() => false) : false;
}

export async function requestSpeechRecognition(): Promise<boolean> {
  return native?.requestSpeechRecognition ? native.requestSpeechRecognition().catch(() => false) : false;
}

/** The microphone, and speech recognition too when `recognize`; false when either is refused. */
export async function requestVoice({ recognize }: { recognize: boolean }): Promise<boolean> {
  if (!(await requestMicrophone())) return false;
  return recognize ? requestSpeechRecognition() : true;
}

// ── Recording and playback ───────────────────────────────────────────────────────────────────────────────────────

/** Records the learner until a pause after speech, or `maxSeconds`. */
export async function recordSamples(maxSeconds: number): Promise<Recording | SpeechFailure> {
  if (!native?.recordSamples) return nativeMissing('Recording');
  return settleNative(native.recordSamples(maxSeconds));
}

/**
 * A copy of a recording without the silence at both ends (about 0.8 s each, 3.2), for playing next to the model;
 * null when it holds no voice or can't be read. The copy sits beside the original; delete both when done.
 */
export async function trimRecording(uri: string): Promise<{ uri: string; durationMs: number } | null> {
  try {
    const trimmed = trimWav(await new File(uri).bytes());
    if (!trimmed) return null;
    const out = new File(uri.replace(/\.wav$/i, '') + '-trimmed.wav');
    out.create({ overwrite: true });
    out.write(trimmed.bytes);
    return { uri: out.uri, durationMs: trimmed.durationMs };
  } catch {
    return null;
  }
}

/**
 * Whether listening can be stopped by a tap (`stopListening`); builds before V2 stop on silence alone, so the
 * VoiceButton is then given no `onStop`.
 */
export function canStopListening(): boolean {
  return typeof native?.stopListening === 'function';
}

/** Ends the recording or recognition that is listening, as the silence would (what was said is kept). */
export async function stopListening(): Promise<boolean> {
  return native?.stopListening ? native.stopListening().catch(() => false) : false;
}

/**
 * Follows the microphone's loudness while anything listens, as a level from 0 to 1 (`levelFromDb`); returns the
 * unsubscribe. Without the event (tests, builds before V2) nothing is ever called.
 */
export function watchVoiceLevel(listener: (level: number) => void): () => void {
  if (typeof native?.addListener !== 'function') return () => undefined;
  try {
    const sub = native.addListener('onVoiceLevel', (event) => listener(levelFromDb(event.db)));
    return () => sub.remove();
  } catch {
    return () => undefined;
  }
}

/** The loudness line of a WAV (a recording or a rendering), its silence at both ends left out; null without voice. */
export async function readLoudness(uri: string): Promise<Loudness | null> {
  try {
    return wavLoudness(await new File(uri).bytes());
  } catch {
    return null;
  }
}

/** The iOS voice saying `text`, written to a WAV (rate on expo-speech's scale). */
export async function renderSpeech(text: string, voice: string | null, rate: number): Promise<{ ok: true; uri: string } | SpeechFailure> {
  if (!native?.renderSpeech) return nativeMissing('Rendering speech');
  return settleNative(native.renderSpeech(text, voice, rate));
}

let player: AudioPlayer | null = null;
let finishPlaying: (() => void) | null = null;

/**
 * Plays a file (a recording or a rendering) and resolves when it ends, or after `maxMs` should the end never be
 * reported. Starting another stops this one, which then resolves.
 */
export function playRecording(uri: string, maxMs = 15000): Promise<void> {
  finishPlaying?.();
  player ??= createAudioPlayer(null);
  const playing = player;
  return new Promise<void>((resolve) => {
    const sub = playing.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) done();
    });
    const timer = setTimeout(done, maxMs);
    function done() {
      if (finishPlaying !== done) return;
      finishPlaying = null;
      sub.remove();
      clearTimeout(timer);
      resolve();
    }
    finishPlaying = done;
    playing.replace({ uri });
    void playing.seekTo(0);
    playing.play();
  });
}

/** Stops whatever `playRecording` is playing. */
export function stopPlayback(): void {
  player?.pause();
  finishPlaying?.();
}

/** Deletes recordings and renderings (and any copies made from them); missing ones are skipped. */
export function deleteRecordings(uris: readonly string[]): void {
  for (const uri of uris) {
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // Already gone, or Caches was cleared.
    }
  }
}

// ── Recognition ──────────────────────────────────────────────────────────────────────────────────────────────────

/** Listens until a pause after speech and recognises Japanese on the device. */
export async function recognizeSpeech(maxSeconds: number, engine: RecognitionEngine): Promise<Recognition | SpeechFailure> {
  if (!native?.recognizeSpeech) return nativeMissing('Speech recognition');
  return settleNative(native.recognizeSpeech(maxSeconds, engine));
}

/** Does the engine's slow setup now, so the first Listen starts at once; failures show up again on Listen. */
export async function prepareRecognition(engine: RecognitionEngine): Promise<{ ok: true; ms: number } | SpeechFailure> {
  if (!native?.prepareRecognition) return nativeMissing('Speech recognition');
  return settleNative(native.prepareRecognition(engine));
}

/** Listens and says whether what was heard is `expected` (spelling, else sound: `matchHeardWord`). */
export async function hearWord(
  expected: VoiceTarget,
  maxSeconds: number,
  engine: RecognitionEngine,
): Promise<(Recognition & { match: HeardMatch }) | SpeechFailure> {
  const heard = await recognizeSpeech(maxSeconds, engine);
  if (!heard.ok) return heard;
  return { ...heard, match: await matchHeardWord(expected, heard) };
}
