import { requireOptionalNativeModule } from 'expo';

import type { ModelField, ModelOptions } from '@/utils/dialoguePrompt';
import type { TouchKind } from '@/utils/ink';

/** Native side (modules/kanji-input): only in the installed app, never in the tests. */
interface KanjiInputModule {
  startTouchTracking(): Promise<void>;
  touchKind(x: number, y: number): 'pencil' | 'finger' | null;
  recognizeText(uri: string): Promise<string[]>;
  // The speaking test's on-device model (docs/speaking.md 3.3); absent in builds before 2.16.0. A result or
  // { error, message }. The voice functions of the same module are declared in services/voice.ts.
  languageModelAvailability?(): string;
  generateText?(instructions: string, prompt: string): Promise<NativeResult<{ text: string; ms: number }>>;
  // 2.16.3: guided answers and conversation sessions. `spec` is JSON: { fields, temperature, maximumResponseTokens }.
  generateFields?(instructions: string, prompt: string, spec: string): Promise<NativeResult<{ fields: Record<string, unknown>; ms: number }>>;
  startConversation?(instructions: string): Promise<NativeResult<{ id: string }>>;
  converse?(id: string, prompt: string, spec: string): Promise<NativeResult<{ fields: Record<string, unknown>; ms: number }>>;
  endConversation?(id: string): void;
}

export type NativeResult<T> = T | { error: string; message: string };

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

// ── The speaking test's on-device model (docs/speaking.md 3.3) ─────────────────────────────────────────────────────

/** A failure by code (noModule when the build has no such function; the rest come from the Swift side). */
export interface SpeechFailure {
  ok: false;
  error: string;
  message: string;
}

/** The failure for a function this build (or the tests) doesn't have. */
export const nativeMissing = (what: string): SpeechFailure => ({ ok: false, error: 'noModule', message: `${what} needs the installed app.` });

/** A native call's answer, with `ok`; a thrown error becomes a failure too. */
export async function settleNative<T extends object>(call: Promise<NativeResult<T>>): Promise<(T & { ok: true }) | SpeechFailure> {
  try {
    const result = await call;
    if ('error' in result) return { ok: false, error: String(result.error), message: String(result.message) };
    return { ...result, ok: true };
  } catch (error) {
    return { ok: false, error: 'failed', message: error instanceof Error ? error.message : String(error) };
  }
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
  if (!native?.generateText) return nativeMissing('The on-device model');
  return settleNative(native.generateText(instructions, prompt));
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
  if (!native?.generateFields) return nativeMissing('The on-device model');
  return settleNative(native.generateFields(instructions, prompt, modelSpec(fields, options)));
}

/** Starts a conversation: one session that keeps every turn (its transcript), with these instructions. */
export async function startConversation(instructions: string): Promise<{ ok: true; id: string } | SpeechFailure> {
  if (!native?.startConversation) return nativeMissing('The on-device model');
  return settleNative(native.startConversation(instructions));
}

/** The conversation's next answer to `prompt`, as fields. Fails with `contextWindow` when the session is full. */
export async function converse(id: string, prompt: string, fields: readonly ModelField[], options: ModelOptions): Promise<ModelAnswer> {
  if (!native?.converse) return nativeMissing('The on-device model');
  return settleNative(native.converse(id, prompt, modelSpec(fields, options)));
}

/** Ends a conversation and frees its session; unknown ids are ignored. */
export function endConversation(id: string): void {
  try {
    native?.endConversation?.(id);
  } catch {
    // Nothing to free.
  }
}
