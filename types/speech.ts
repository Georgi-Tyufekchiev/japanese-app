export interface SpeechOptions {
  /** 1 = normal speed. */
  rate: number;
  /** 1 = normal pitch. */
  pitch: number;
}

export const DEFAULT_SPEECH_OPTIONS: SpeechOptions = { rate: 1, pitch: 1 };
export const SPEECH_RATE_RANGE = [0.5, 1.5] as const;
export const SPEECH_PITCH_RANGE = [0.5, 1.5] as const;
