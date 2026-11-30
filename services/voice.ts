import { requireOptionalNativeModule } from 'expo';

import { chooseEngine, levelFromDb, type RecognitionEngine } from '@/utils/voice';
import type { Heard } from '@/utils/voiceMatch';

import { nativeMissing, settleNative, type NativeResult, type SpeechFailure } from './nativeInput';

export type { RecognitionEngine, SpeechFailure };

/**
 * The voice for cards answered aloud (docs/speaking.md): on-device recognition, the permissions, and which engine to
 * use. Native code (modules/kanji-input) only collects the audio; matching is TypeScript (utils/voiceMatch.ts,
 * services/db/voiceMatch.ts). Without the native module (tests, Expo Go) nothing is available and every call fails
 * with `noModule`.
 */

/** The voice side of modules/kanji-input; each call gives a result or { error, message }. */
interface VoiceModule {
  // legacyOnDevice from 2.16.3.
  deviceInfo?(): { model: string; system: string; legacyOnDevice?: boolean };
  requestMicrophone?(): Promise<boolean>;
  requestSpeechRecognition?(): Promise<boolean>;
  recognizeSpeech?(maxSeconds: number, engine: RecognitionEngine): Promise<NativeResult<Omit<Recognition, 'ok'>>>;
  // 2.16.3: the engine's slow setup ahead of the first tap.
  prepareRecognition?(engine: RecognitionEngine): Promise<NativeResult<{ ready: true; ms: number }>>;
  // Tap to stop, and the microphone's loudness while listening.
  stopListening?(): Promise<boolean>;
  addListener?(event: 'onVoiceLevel', listener: (event: { db: number }) => void): { remove(): void };
}

const native = requireOptionalNativeModule<VoiceModule>('KanjiInput');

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
  /** On-device recognition. */
  recognize: boolean;
}

/** What this build can do; false without the native module. */
export function voiceAvailability(): VoiceAvailability {
  return { recognize: typeof native?.recognizeSpeech === 'function' };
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

// ── Listening ────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Whether listening can be stopped by a tap (`stopListening`); older builds stop on silence alone, so the
 * VoiceButton is then given no `onStop`.
 */
export function canStopListening(): boolean {
  return typeof native?.stopListening === 'function';
}

/** Ends the recognition that is listening, as the silence would (what was said is kept). */
export async function stopListening(): Promise<boolean> {
  return native?.stopListening ? native.stopListening().catch(() => false) : false;
}

/**
 * Follows the microphone's loudness while anything listens, as a level from 0 to 1 (`levelFromDb`); returns the
 * unsubscribe. Without the event (tests, older builds) nothing is ever called.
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
