/**
 * Shared voice pieces for cards answered aloud (docs/speaking.md), the pure part: which recognition engine to use, and
 * the microphone's loudness as VoiceButton's ring level. The phone side is `services/voice.ts`.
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

/** Microphone loudness (dBFS) as the ring's level: 0 at a quiet room, 1 at a clear voice close to the phone. */
const QUIET_DB = -55;
const LOUD_DB = -15;

export function levelFromDb(db: number): number {
  if (!Number.isFinite(db)) return 0;
  return Math.max(0, Math.min(1, (db - QUIET_DB) / (LOUD_DB - QUIET_DB)));
}
