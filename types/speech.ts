export interface SpeechOptions {
  /** 1 = normal speed. */
  rate: number;
  /** 1 = normal pitch. */
  pitch: number;
  /** Chosen system voice identifier; null = the most natural installed Japanese voice. */
  voice: string | null;
  /** Speak the reading when a writing review prompt or a flashcard's back appears. */
  autoPlay: boolean;
}

export const DEFAULT_SPEECH_OPTIONS: SpeechOptions = { rate: 1, pitch: 1, voice: null, autoPlay: true };
export const SPEECH_RATE_RANGE = [0.5, 1.5] as const;
export const SPEECH_PITCH_RANGE = [0.5, 1.5] as const;
