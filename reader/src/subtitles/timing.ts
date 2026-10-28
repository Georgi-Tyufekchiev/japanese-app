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

/**
 * Where A / S / D jump (docs/pc-reader.md 7.5): the start of the previous line, of the line being shown (or the last
 * one before a gap), or of the next one. Null when there is no such line.
 */
export function jumpTarget(cues: readonly Cue[], ms: number, move: -1 | 0 | 1): number | null {
  let last = -1;
  for (let lo = 0, hi = cues.length - 1; lo <= hi; ) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].startMs <= ms) {
      last = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  const target = cues[last + move];
  // Before the first line, "next" is the first line.
  if (last === -1 && move === 1) return cues[0]?.startMs ?? null;
  return last === -1 ? null : (target?.startMs ?? null);
}
