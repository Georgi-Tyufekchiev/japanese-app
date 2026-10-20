import { setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';

let audioModePromise: Promise<void> | null = null;

/**
 * iOS silences apps using the default audio session when the ringer switch is off, and offers no API to
 * read the switch. Switching the session to playback lets pronunciation play regardless of the switch,
 * like a dictionary app. Done once, lazily, on first use.
 */
function ensurePlaybackAudioMode(): Promise<void> {
  audioModePromise ??= setAudioModeAsync({ playsInSilentMode: true }).catch(() => {
    audioModePromise = null; // retry next time; speech still works when the ringer is on
  });
  return audioModePromise;
}

/**
 * Dictionary reading notation -> speakable kana:
 *   は.れる -> はれる (okurigana dot), -び -> び (affix dash), せい / セイ unchanged.
 */
export function speakableReading(reading: string): string {
  return reading.replace(/[.\-－]/g, '');
}

/** Speaks Japanese text with the system ja-JP voice, interrupting anything already playing. */
export async function speakJapanese(text: string): Promise<void> {
  const utterance = text.trim();
  if (!utterance) return;
  await ensurePlaybackAudioMode();
  Speech.stop();
  Speech.speak(utterance, { language: 'ja-JP' });
}
