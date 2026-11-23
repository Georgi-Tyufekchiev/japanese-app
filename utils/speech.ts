import { setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';

import { DEFAULT_SPEECH_OPTIONS, type SpeechOptions } from '@/types/speech';

import { speakableReading } from './speechText';
import { resolveVoice, type VoiceInfo } from './voices';

let audioModePromise: Promise<void> | null = null;
let voicesPromise: Promise<VoiceInfo[]> | null = null;

let speechOptions: SpeechOptions = DEFAULT_SPEECH_OPTIONS;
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
 * like a dictionary app. Done once, at startup (prepareSpeech) or else on first use.
 */
function ensurePlaybackAudioMode(): Promise<void> {
  audioModePromise ??= setAudioModeAsync({ playsInSilentMode: true }).catch(() => {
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
    await ensurePlaybackAudioMode();
    await updateVoice();
    Speech.speak('あ', { language: 'ja-JP', voice: voiceId ?? undefined, volume: 0 });
  })().catch(() => undefined);
}

export { speakableReading } from './speechText';

/** The voice and rate `speakJapanese` uses now (the speaking test renders the same voice to a file). */
export function currentVoice(): { identifier: string | null; rate: number } {
  return { identifier: voiceId, rate: speechOptions.rate };
}

/**
 * Speaks Japanese text with the chosen (or most natural installed) Japanese voice, interrupting
 * anything already playing. `slower` (e.g. 0.6) scales the learner's speed down, for the listening
 * drill's slow replay.
 */
export async function speakJapanese(text: string, { slower = 1 }: { slower?: number } = {}): Promise<void> {
  const utterance = text.trim();
  if (!utterance) return;
  await ensurePlaybackAudioMode();
  // Stopping an idle synthesizer right before speaking can clip the start of the next word.
  if (await Speech.isSpeakingAsync()) Speech.stop();
  Speech.speak(utterance, {
    language: 'ja-JP',
    voice: voiceId ?? undefined,
    rate: speechOptions.rate * slower,
    pitch: speechOptions.pitch,
  });
}

/**
 * Speaks as `speakJapanese` does and resolves when the voice has finished, was stopped or failed (Repeat after me
 * waits for the model before it listens), or after `maxMs` should no end be reported. Resolves with how long it spoke.
 */
export async function speakJapaneseUntilDone(text: string, { slower = 1, maxMs = 20000 }: { slower?: number; maxMs?: number } = {}): Promise<number> {
  const utterance = text.trim();
  if (!utterance) return 0;
  await ensurePlaybackAudioMode();
  if (await Speech.isSpeakingAsync()) Speech.stop();
  const started = Date.now();
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, maxMs);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    Speech.speak(utterance, {
      language: 'ja-JP',
      voice: voiceId ?? undefined,
      rate: speechOptions.rate * slower,
      pitch: speechOptions.pitch,
      onDone: done,
      onStopped: done,
      onError: done,
    });
  });
  return Date.now() - started;
}

/** Stops the voice if it is speaking (before recording: the model never plays while the learner speaks). */
export async function stopSpeaking(): Promise<void> {
  if (await Speech.isSpeakingAsync().catch(() => false)) Speech.stop();
}

/** Speaks text unless the learner turned off auto-play (Settings → Speech); for prompts and card backs. */
export function speakAutomatically(text: string): void {
  if (speechOptions.autoPlay) void speakJapanese(speakableReading(text));
}
