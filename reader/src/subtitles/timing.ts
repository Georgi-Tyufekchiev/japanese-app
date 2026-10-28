import type { Cue } from './types';

/**
 * The line on screen at `ms` in cues sorted by start: the latest one started that hasn't ended, or -1. A binary
 * search, so the time-following loop can ask every frame (docs/pc-reader.md 6.5).
 */
export function cueIndexAt(cues: readonly Cue[], ms: number): number {
  let lo = 0;
  let hi = cues.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].startMs <= ms) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found >= 0 && cues[found].endMs > ms ? found : -1;
}
