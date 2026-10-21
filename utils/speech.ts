import { setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';

import { DEFAULT_SPEECH_OPTIONS, type SpeechOptions } from '@/types/speech';

let audioModePromise: Promise<void> | null = null;

let speechOptions: SpeechOptions = DEFAULT_SPEECH_OPTIONS;

/** Rate and pitch for all later speech (loaded from settings at startup, changed in Settings). */
export function setSpeechOptions(options: SpeechOptions): void {
  speechOptions = options;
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
 * Gets speech ready before the first tap: switching the audio session and loading the voice during the
 * first utterance made its start choppy.
 */
export function prepareSpeech(): void {
  void ensurePlaybackAudioMode();
  Speech.getAvailableVoicesAsync().catch(() => undefined);
}

/**
 * Dictionary reading notation -> speakable kana:
 *   は.れる -> はれる (okurigana dot), -び -> び (affix dash), せい / セイ unchanged.
 */
export function speakableReading(reading: string): string {
  return reading.replace(/[.\-－]/g, '');
}

/**
 * Speaks Japanese text with the system ja-JP voice, interrupting anything already playing.
 * `slower` (e.g. 0.6) scales the learner's speed down, for the listening drill's slow replay.
 */
export async function speakJapanese(text: string, { slower = 1 }: { slower?: number } = {}): Promise<void> {
  const utterance = text.trim();
  if (!utterance) return;
  await ensurePlaybackAudioMode();
  Speech.stop();
  Speech.speak(utterance, { language: 'ja-JP', rate: speechOptions.rate * slower, pitch: speechOptions.pitch });
}
