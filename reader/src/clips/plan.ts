/**
 * When to record a line's sound (docs/pc-reader.md 4.7, "Audio clips"): pure, so the rules are tested without a
 * video. A recording for a line runs from the end of the line before (a little more than the line's own start when
 * the gap is long) to 300 ms after the line ends, in real time while the video plays. It is thrown away when the
 * video is seeked, played at another speed or showing an ad meanwhile, because the clip would not be the line. A pause
 * (a word looked up, auto-pause, buffering) only holds it: it goes on where it stopped when the video plays on from
 * there, and a line already said is finished at once.
 */

export interface PlannerCue {
  startMs: number;
  endMs: number;
}

export const CLIP_LIMITS = {
  /** Most before the line's start, and least (the first 0.4 s of a stream can be lost; a cue may start a bit late). */
  leadMaxMs: 800,
  leadMinMs: 100,
  /** After the line ends. */
  tailMs: 300,
  /** A longer window is not a line worth a clip. */
  maxMs: 20_000,
  /** A recording begins only at the start of its window, so a clip never begins half way into the line. */
  startSlackMs: 400,
  /** The video's clock may differ this much from the wall clock between two ticks before it counts as a jump. */
  jumpMs: 350,
  /** Clips kept in memory until their line is mined. */
  keep: 10,
  /** A saved clip larger than this is not kept (32 kbit/s is about 4 KB a second). */
  maxBytes: 300_000,
} as const;

export interface ClipWindow {
  fromMs: number;
  toMs: number;
}

/** The video time a line's recording covers; null for a line that is too long or has no place. */
export function clipWindow(cues: readonly PlannerCue[], index: number): ClipWindow | null {
  const cue = cues[index];
  if (!cue) return null;
  const { leadMaxMs, leadMinMs, tailMs, maxMs } = CLIP_LIMITS;
  const previousEnd = index > 0 ? cues[index - 1].endMs : Number.NEGATIVE_INFINITY;
  const fromMs = Math.max(0, Math.min(Math.max(previousEnd, cue.startMs - leadMaxMs), cue.startMs - leadMinMs));
  const toMs = Math.max(cue.endMs, cue.startMs) + tailMs;
  return toMs - fromMs <= maxMs ? { fromMs, toMs } : null;
}

/** What the video is doing at this moment. `wallMs` is a monotonic clock (performance.now()). */
export interface PlayerTick {
  timeMs: number;
  wallMs: number;
  playing: boolean;
  rate: number;
  /** An ad is showing (YouTube plays ads in the same video). */
  ad: boolean;
}

export type PlanStep =
  | { kind: 'start'; index: number }
  | { kind: 'finish'; index: number }
  /** The video paused in the line: the recording waits (MediaRecorder.pause), so the pause is not in the clip. */
  | { kind: 'hold'; index: number }
  /** The video plays on from where it paused. */
  | { kind: 'resume'; index: number }
  /** Thrown away: the video did something that makes the recording not the line. */
  | { kind: 'discard'; index: number };

/** First index whose start is at or after `ms`, in cues sorted by start. */
function firstStartingAt(cues: readonly PlannerCue[], ms: number): number {
  let low = 0;
  let high = cues.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (cues[mid].startMs < ms) low = mid + 1;
    else high = mid;
  }
  return low;
}

/** Decides, tick by tick, which recordings start, finish or are thrown away. Several can run at once (windows overlap). */
export class ClipPlanner {
  private readonly active = new Map<number, ClipWindow>();
  /** Active recordings waiting through a pause. */
  private readonly held = new Set<number>();
  /** Lines finished or thrown away on this pass: not started again until the video leaves their window. */
  private readonly passed = new Set<number>();
  private last: { timeMs: number; wallMs: number } | null = null;

  /** Forget everything (the track or the video changed). Answers the recordings to throw away. */
  reset(): PlanStep[] {
    const steps = [...this.active.keys()].map((index): PlanStep => ({ kind: 'discard', index }));
    this.active.clear();
    this.held.clear();
    this.passed.clear();
    this.last = null;
    return steps;
  }

  tick(cues: readonly PlannerCue[], tick: PlayerTick): PlanStep[] {
    const steps: PlanStep[] = [];
    const { timeMs, wallMs } = tick;
    const jumped = this.last !== null && Math.abs(timeMs - this.last.timeMs - (wallMs - this.last.wallMs)) > CLIP_LIMITS.jumpMs;
    this.last = { timeMs, wallMs };

    // While paused the video's clock stands still and the wall clock goes on; the ticks keep `last` current, so a seek
    // made during the pause is still a jump on the next tick.
    if (tick.rate !== 1 || tick.ad || jumped) {
      for (const index of this.active.keys()) {
        steps.push({ kind: 'discard', index });
        this.passed.add(index);
      }
      this.active.clear();
      this.held.clear();
      this.forgetPassed(cues, timeMs);
      // Nothing starts on the tick that jumped; the next tick may.
      return steps;
    }

    if (!tick.playing) {
      for (const [index, window] of this.active) {
        if (this.held.has(index)) continue;
        // The line is said (only some of the 300 ms after it is missing, as when auto-pause stops at its end): kept now.
        if (timeMs >= window.toMs - CLIP_LIMITS.tailMs) {
          steps.push({ kind: 'finish', index });
          this.active.delete(index);
          this.passed.add(index);
        } else {
          steps.push({ kind: 'hold', index });
          this.held.add(index);
        }
      }
      this.forgetPassed(cues, timeMs);
      // Nothing starts while the video does not play.
      return steps;
    }

    for (const index of this.held) steps.push({ kind: 'resume', index });
    this.held.clear();

    for (const [index, window] of this.active) {
      if (timeMs >= window.toMs) {
        steps.push({ kind: 'finish', index });
        this.active.delete(index);
        this.passed.add(index);
      }
    }
    this.forgetPassed(cues, timeMs);

    // A window starts at or before its cue's start, and at most `leadMaxMs` before it.
    const from = firstStartingAt(cues, timeMs - CLIP_LIMITS.startSlackMs);
    for (let index = Math.max(0, from - 1); index < cues.length && cues[index].startMs <= timeMs + CLIP_LIMITS.leadMaxMs; index++) {
      if (this.active.has(index) || this.passed.has(index)) continue;
      const window = clipWindow(cues, index);
      if (!window || timeMs < window.fromMs || timeMs > window.fromMs + CLIP_LIMITS.startSlackMs || timeMs >= window.toMs) continue;
      this.active.set(index, window);
      steps.push({ kind: 'start', index });
    }
    return steps;
  }

  private forgetPassed(cues: readonly PlannerCue[], timeMs: number): void {
    for (const index of this.passed) {
      const window = clipWindow(cues, index);
      if (!window || timeMs < window.fromMs || timeMs > window.toMs) this.passed.delete(index);
    }
  }
}

/** The last few clips, by line: the oldest goes when the ring is full. */
export class ClipRing<T> {
  private readonly items = new Map<string, T>();
  constructor(private readonly max: number = CLIP_LIMITS.keep) {}

  set(id: string, item: T): void {
    this.items.delete(id);
    this.items.set(id, item);
    while (this.items.size > this.max) this.items.delete(this.items.keys().next().value as string);
  }

  get(id: string): T | undefined {
    return this.items.get(id);
  }

  clear(): void {
    this.items.clear();
  }

  get size(): number {
    return this.items.size;
  }
}
