import type { EmbedStrategy } from './youtubeBridge';

/** The Video test's "Try all": each strategy gets this long with the video, after a seek to `TRIAL_SEEK_SEC`. */
export const TRIAL_MS = 8000;
export const TRIAL_SEEK_SEC = 30;
/** The time must move this far (ms) for a strategy to count as playing. */
export const TRIAL_MIN_MOVE_MS = 2000;

export interface TrialInput {
  strategy: EmbedStrategy;
  /** Every `time` the page posted during the trial (ms). */
  samples: readonly number[];
  /** The last error the page or the web view reported. */
  error: { code: number; text?: string } | null;
  /** Whether `ready` came. */
  ready: boolean;
}

export interface TrialResult {
  strategy: EmbedStrategy;
  ok: boolean;
  /** "plays ✓ (time moved 30→36 s)", "error 153", "no ready", "ready, time did not move". */
  summary: string;
}

/** What one strategy did in its trial. Playing wins over a late error. Pure. */
export function judgeTrial({ strategy, samples, error, ready }: TrialInput): TrialResult {
  if (samples.length > 0) {
    const from = samples.find((ms) => ms >= (TRIAL_SEEK_SEC - 1) * 1000) ?? samples[0];
    const to = samples[samples.length - 1];
    if (to - from >= TRIAL_MIN_MOVE_MS) {
      return { strategy, ok: true, summary: `plays ✓ (time moved ${Math.round(from / 1000)}→${Math.round(to / 1000)} s)` };
    }
  }
  if (error) {
    const text = error.text ? ` (${error.text.slice(0, 60)})` : '';
    return { strategy, ok: false, summary: `error ${error.code}${text}` };
  }
  return { strategy, ok: false, summary: ready ? 'ready, time did not move' : 'no ready' };
}

export const formatTrial = (result: TrialResult): string => `${result.strategy}: ${result.summary}`;
