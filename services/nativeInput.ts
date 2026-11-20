import { requireOptionalNativeModule } from 'expo';

import type { ModelField, ModelOptions } from '@/utils/dialoguePrompt';
import type { TouchKind } from '@/utils/ink';
import type { RecognitionEngine } from '@/utils/speakingTest';

export type { RecognitionEngine };

/** Native side (modules/kanji-input): only in the installed app, never in the tests. */
interface KanjiInputModule {
  startTouchTracking(): Promise<void>;
  touchKind(x: number, y: number): 'pencil' | 'finger' | null;
  recognizeText(uri: string): Promise<string[]>;
  // The speaking test (docs/speaking.md 3); absent in builds before 2.16.0. A result or { error, message }.
  // legacyOnDevice from 2.16.3.
  deviceInfo?(): { model: string; system: string; legacyOnDevice?: boolean };
  requestMicrophone?(): Promise<boolean>;
  recordSamples?(maxSeconds: number): Promise<NativeResult<Recording>>;
  renderSpeech?(text: string, voice: string | null, rate: number): Promise<NativeResult<{ uri: string }>>;
  requestSpeechRecognition?(): Promise<boolean>;
  recognizeSpeech?(maxSeconds: number, engine: RecognitionEngine): Promise<NativeResult<Omit<Recognition, 'ok'>>>;
  // 2.16.3: the engine's slow setup ahead of the first tap.
  prepareRecognition?(engine: RecognitionEngine): Promise<NativeResult<{ ready: true; ms: number }>>;
  languageModelAvailability?(): string;
  generateText?(instructions: string, prompt: string): Promise<NativeResult<{ text: string; ms: number }>>;
  // 2.16.3: guided answers and conversation sessions. `spec` is JSON: { fields, temperature, maximumResponseTokens }.
  generateFields?(instructions: string, prompt: string, spec: string): Promise<NativeResult<{ fields: Record<string, unknown>; ms: number }>>;
  startConversation?(instructions: string): Promise<NativeResult<{ id: string }>>;
  converse?(id: string, prompt: string, spec: string): Promise<NativeResult<{ fields: Record<string, unknown>; ms: number }>>;
  endConversation?(id: string): void;
}

type NativeResult<T> = T | { error: string; message: string };

const native = requireOptionalNativeModule<KanjiInputModule>('KanjiInput');

/** Whether touches can be told apart (Apple Pencil or finger) and text read from images. */
export const hasNativeInput = native !== null;

let pencilSeen = false;

/** Starts watching touches so `touchKind` can answer; a no-op without the module. */
export function startPencilTracking(): void {
  native?.startTouchTracking().catch(() => undefined);
}

/** Pencil or finger for a touch at this page point, or null when unknown (no module, or not found). */
export function touchKind(pageX: number, pageY: number): TouchKind {
  if (!native) return null;
  try {
    const kind = native.touchKind(pageX, pageY);
    if (kind === 'pencil') pencilSeen = true;
    return kind;
  } catch {
    return null;
  }
}

/** Whether Apple Pencil has touched the screen since the app started. */
export function hasSeenPencil(): boolean {
  return pencilSeen;
}

/** The lines of Japanese text in an image file, in reading order (Vision, on the device). */
export async function recognizeText(uri: string): Promise<string[]> {
  if (!native) throw new Error('Reading text from images needs the installed app.');
  return native.recognizeText(uri);
}

// ── The speaking test (docs/speaking.md 3) ───────────────────────────────────────────────────────────────────────

/** A failure by code (noModule when the build has no such function; the rest come from the Swift side). */
export interface SpeechFailure {
  ok: false;
  error: string;
  message: string;
}

export interface Recording {
  /** A mono 16 kHz 16-bit WAV in Caches (file://). */
  uri: string;
  durationMs: number;
  sampleRate: number;
  /** Whether anything above the silence threshold was heard. */
  heardSpeech: boolean;
  stoppedBy: 'silence' | 'time' | 'cancelled';
}

export interface Recognition {
  ok: true;
  engine: RecognitionEngine;
  transcript: string;
  alternatives: string[];
  /** From the end of listening to the answer. */
  ms: number;
  /** From the call until the microphone was running (absent before 2.16.3). */
  startMs?: number;
}

/** Whether this build has the speaking test's native side (the Settings row shows only then). */
export const hasSpeakingTest = typeof native?.recordSamples === 'function';

const missing = (what: string): SpeechFailure => ({ ok: false, error: 'noModule', message: `${what} needs the installed app.` });

async function settle<T extends object>(call: Promise<NativeResult<T>>): Promise<(T & { ok: true }) | SpeechFailure> {
  try {
    const result = await call;
    if ('error' in result) return { ok: false, error: String(result.error), message: String(result.message) };
    return { ...result, ok: true };
  } catch (error) {
    return { ok: false, error: 'failed', message: error instanceof Error ? error.message : String(error) };
  }
}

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

export async function requestMicrophone(): Promise<boolean> {
  return native?.requestMicrophone ? native.requestMicrophone().catch(() => false) : false;
}

export async function requestSpeechRecognition(): Promise<boolean> {
  return native?.requestSpeechRecognition ? native.requestSpeechRecognition().catch(() => false) : false;
}

/** Records the learner until a pause after speech, or `maxSeconds`. */
export async function recordSamples(maxSeconds: number): Promise<(Recording & { ok: true }) | SpeechFailure> {
  if (!native?.recordSamples) return missing('Recording');
  return settle(native.recordSamples(maxSeconds));
}

/** The iOS voice saying `text`, written to a WAV (rate on expo-speech's scale). */
export async function renderSpeech(text: string, voice: string | null, rate: number): Promise<{ ok: true; uri: string } | SpeechFailure> {
  if (!native?.renderSpeech) return missing('Rendering speech');
  return settle(native.renderSpeech(text, voice, rate));
}

/** Listens until a pause after speech and recognises Japanese on the device. */
export async function recognizeSpeech(maxSeconds: number, engine: RecognitionEngine): Promise<Recognition | SpeechFailure> {
  if (!native?.recognizeSpeech) return missing('Speech recognition');
  return settle(native.recognizeSpeech(maxSeconds, engine));
}

/** Does the engine's slow setup now, so the first Listen starts at once; failures show up again on Listen. */
export async function prepareRecognition(engine: RecognitionEngine): Promise<{ ok: true; ms: number } | SpeechFailure> {
  if (!native?.prepareRecognition) return missing('Speech recognition');
  return settle(native.prepareRecognition(engine));
}

/** "available", or why Apple's on-device model can't run (deviceNotEligible, appleIntelligenceNotEnabled, …). */
export function languageModelAvailability(): string {
  try {
    return native?.languageModelAvailability?.() ?? 'noModule';
  } catch {
    return 'unavailable';
  }
}

/** Apple's on-device model's answer: text in, text out. */
export async function generateText(instructions: string, prompt: string): Promise<{ ok: true; text: string; ms: number } | SpeechFailure> {
  if (!native?.generateText) return missing('The on-device model');
  return settle(native.generateText(instructions, prompt));
}

/** What the native side gets for a guided answer: the fields (a string or a list of strings each) and the options. */
const modelSpec = (fields: readonly ModelField[], options: ModelOptions): string => JSON.stringify({ fields, ...options });

export type ModelAnswer = { ok: true; fields: Record<string, unknown>; ms: number } | SpeechFailure;

/** A one-shot guided answer: the model fills these fields (guided generation), within the options' token cap. */
export async function generateFields(
  instructions: string,
  prompt: string,
  fields: readonly ModelField[],
  options: ModelOptions,
): Promise<ModelAnswer> {
  if (!native?.generateFields) return missing('The on-device model');
  return settle(native.generateFields(instructions, prompt, modelSpec(fields, options)));
}

/** Starts a conversation: one session that keeps every turn (its transcript), with these instructions. */
export async function startConversation(instructions: string): Promise<{ ok: true; id: string } | SpeechFailure> {
  if (!native?.startConversation) return missing('The on-device model');
  return settle(native.startConversation(instructions));
}

/** The conversation's next answer to `prompt`, as fields. Fails with `contextWindow` when the session is full. */
export async function converse(id: string, prompt: string, fields: readonly ModelField[], options: ModelOptions): Promise<ModelAnswer> {
  if (!native?.converse) return missing('The on-device model');
  return settle(native.converse(id, prompt, modelSpec(fields, options)));
}

/** Ends a conversation and frees its session; unknown ids are ignored. */
export function endConversation(id: string): void {
  try {
    native?.endConversation?.(id);
  } catch {
    // Nothing to free.
  }
}
