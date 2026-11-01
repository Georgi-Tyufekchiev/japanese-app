import type { Cue } from '../subtitles/types';
import type { LyricLine } from './types';

/**
 * The line being sung at `ms` in lines sorted by start: the latest one that has started, or -1 before the first. Unlike
 * a subtitle, a lyric stays up through the gap that follows it until the next line starts (a binary search, so the
 * clock can ask every frame).
 */
export function lyricIndexAt(lines: readonly LyricLine[], ms: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].startMs <= ms) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/**
 * How many characters of the line's text have been sung at `ms`: the words that have started count whole, so a word
 * lights up as it begins. Without word timing it is the whole line once the line has started, none before.
 */
export function sungLength(line: LyricLine, ms: number): number {
  if (!line.words) return ms >= line.startMs ? line.text.length : 0;
  let sung = 0;
  for (const word of line.words) {
    if (word.startMs > ms) break;
    sung += word.text.length;
  }
  return sung;
}

/** How far through the word being sung `ms` is, 0 to 1 (for a gradual fill); 1 for the words already sung. */
export function wordProgress(word: { startMs: number; endMs: number }, ms: number): number {
  if (ms >= word.endMs) return 1;
  if (ms <= word.startMs) return 0;
  return (ms - word.startMs) / (word.endMs - word.startMs);
}

/** Every time of the lyrics moved by `offsetMs` (positive: later), never before 0. For correcting a song's timing. */
export function shiftLyrics(lines: readonly LyricLine[], offsetMs: number): LyricLine[] {
  const move = (ms: number) => Math.max(0, ms + offsetMs);
  return lines.map((line) => ({
    ...line,
    startMs: move(line.startMs),
    endMs: move(line.endMs),
    ...(line.words ? { words: line.words.map((w) => ({ ...w, startMs: move(w.startMs), endMs: move(w.endMs) })) } : {}),
  }));
}

/**
 * The lyrics as subtitle cues, so the overlay's breakdown, cache and word popup work on them unchanged. A cue's text is
 * the line's text exactly, so a breakdown piece's `start` is an offset into it and into `sungLength`.
 */
export function lyricsToCues(lines: readonly LyricLine[]): Cue[] {
  return lines.map((line) => ({ startMs: line.startMs, endMs: line.endMs, text: line.text }));
}
