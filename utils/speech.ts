import { setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';

import { DEFAULT_SPEECH_OPTIONS, type SpeechOptions } from '@/types/speech';

import { speakableReading } from './speechText';
import { resolveVoice, type VoiceInfo } from './voices';

let audioModePromise: Promise<void> | null = null;
let voicesPromise: Promise<VoiceInfo[]> | null = null;

let speechOptions: SpeechOptions = DEFAULT_SPEECH_OPTIONS;
/** Bumped by every speak and stop, so parts still waiting their turn (speakJapaneseParts) are dropped. */
let turn = 0;
/** Identifier of the voice in use: the chosen one if installed, else the most natural installed one. */
let voiceId: string | null = null;

/** Installed voices, read once per app run (a voice downloaded meanwhile shows up after a restart). */
export function getInstalledVoices(): Promise<VoiceInfo[]> {
  voicesPromise ??= Speech.getAvailableVoicesAsync().catch(() => {
    voicesPromise = null;
    return [];
  });
  return voicesPromise;
}

async function updateVoice(): Promise<void> {
  voiceId = resolveVoice(await getInstalledVoices(), speechOptions.voice)?.identifier ?? null;
}

/** Rate, pitch and voice for all later speech (loaded from settings at startup, changed in Settings). */
export function setSpeechOptions(options: SpeechOptions): void {
  speechOptions = options;
  void updateVoice();
}

/**
 * iOS silences apps using the default audio session when the ringer switch is off, and offers no API to
 * read the switch. Switching the session to playback lets pronunciation play regardless of the switch,
 * like a dictionary app. Done once, at startup (prepareSpeech) or else on first use. `mixWithOthers` keeps the
 * game's sound effects (services/sfx.ts, the one other caller) from stopping the video in the web view.
 */
export function ensureAudioMode(): Promise<void> {
  audioModePromise ??= setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {
    audioModePromise = null; // retry next time; speech still works when the ringer is on
  });
  return audioModePromise;
}

/**
 * Gets speech ready before the first tap: the audio session, the best installed voice, and a silent
 * utterance so iOS has that voice loaded (loading it during the first real word made it choppy).
 */
export function prepareSpeech(): void {
  void (async () => {
    await ensureAudioMode();
    await updateVoice();
    Speech.speak('あ', { language: 'ja-JP', voice: voiceId ?? undefined, volume: 0 });
  })().catch(() => undefined);
}

export { speakableReading } from './speechText';

/**
 * Speaks Japanese text with the chosen (or most natural installed) Japanese voice, interrupting
 * anything already playing. `slower` (e.g. 0.5) scales the learner's speed down, for the listening
 * drill's slow replay.
 */
export async function speakJapanese(text: string, { slower = 1 }: { slower?: number } = {}): Promise<void> {
  await speakJapaneseParts([text], { slower });
}

/** Pause between parts, ms: at the learner's speed, and on a slower replay. */
const PART_GAP = 300;
const SLOW_PART_GAP = 700;

/**
 * Speaks parts one after another, each its own utterance, a short pause apart (longer when `slower` is under 1):
 * for number listening, where one long kana string runs together (utils/numberListening.ts `spokenChunks`).
 */
export async function speakJapaneseParts(parts: readonly string[], { slower = 1 }: { slower?: number } = {}): Promise<void> {
  const utterances = parts.map((part) => part.trim()).filter((part) => part !== '');
  const mine = (turn += 1);
  if (utterances.length === 0) return;
  await ensureAudioMode();
  if (mine !== turn) return;
  // Stopping an idle synthesizer right before speaking can clip the start of the next word.
  // Waited for: a stop that lands after the next word began would silence that one.
  if (await Speech.isSpeakingAsync()) await Speech.stop();
  if (mine !== turn) return;
  const gap = slower < 1 ? SLOW_PART_GAP : PART_GAP;
  const say = (i: number) => {
    if (mine !== turn) return;
    Speech.speak(utterances[i], {
      language: 'ja-JP',
      voice: voiceId ?? undefined,
      rate: speechOptions.rate * slower,
      pitch: speechOptions.pitch,
      onDone: i + 1 < utterances.length ? () => void setTimeout(() => say(i + 1), gap) : undefined,
    });
  };
  say(0);
}

/** Stops the voice if it is speaking (before recording: the model never plays while the learner speaks). */
export async function stopSpeaking(): Promise<void> {
  turn += 1;
  if (await isSpeaking()) await Speech.stop();
}

/** Is the voice saying something now? */
export const isSpeaking = (): Promise<boolean> => Speech.isSpeakingAsync().catch(() => false);

/** Speaks text unless the learner turned off auto-play (Settings → Speech); for prompts and card backs. */
export function speakAutomatically(text: string): void {
  if (speechOptions.autoPlay) void speakJapanese(speakableReading(text));
}
