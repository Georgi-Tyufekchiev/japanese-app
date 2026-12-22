import { roundOffsetMs } from './reelsFeed';

/**
 * How a song's lyrics are shifted against its video (docs/songs.md 11.6). Most songs need one number; a music video that
 * leaves out or adds a part needs another one from some line on, so the parts before it stay in time. Pure.
 */

/** From the lyric time `fromMs` (a line's own time) on, the lyrics are shifted by `offsetMs`. */
export interface OffsetMark {
  fromMs: number;
  offsetMs: number;
}

export interface SongOffset {
  /** The shift until the first mark. */
  baseMs: number;
  /** In order of `fromMs`. */
  marks: readonly OffsetMark[];
}

/** What a change of the timing is for: the whole song, or from a line on. */
export type TimingScope = 'song' | 'here';

/** The shift at a lyric time. */
export function offsetAt(offset: SongOffset, lyricMs: number): number {
  let ms = offset.baseMs;
  for (const mark of offset.marks) if (mark.fromMs <= lyricMs) ms = mark.offsetMs;
  return ms;
}

/** The video time of a lyric time. */
export const videoAt = (offset: SongOffset, lyricMs: number): number => lyricMs + offsetAt(offset, lyricMs);

/** The lyric time at a video time. Where the video adds a part the lyrics lack, they wait just before the next mark. */
export function lyricAt(offset: SongOffset, videoMs: number): number {
  const { marks } = offset;
  for (let k = marks.length - 1; k >= 0; k--) {
    if (videoMs >= marks[k].fromMs + marks[k].offsetMs) return clampBefore(marks, k + 1, videoMs - marks[k].offsetMs);
  }
  return clampBefore(marks, 0, videoMs - offset.baseMs);
}
const clampBefore = (marks: readonly OffsetMark[], next: number, lyricMs: number): number =>
  next < marks.length ? Math.min(lyricMs, marks[next].fromMs - 1) : lyricMs;

/**
 * The timing with `offsetMs` at the line that starts at `fromMs`: for the whole song every part moves by the same
 * amount; from here on only this part changes (up to the next mark, which the learner set by itself).
 */
export function editOffset(offset: SongOffset, scope: TimingScope, fromMs: number, offsetMs: number): SongOffset {
  if (scope === 'song') {
    const by = offsetMs - offsetAt(offset, fromMs);
    return { baseMs: roundOffsetMs(offset.baseMs + by), marks: offset.marks.map((m) => ({ ...m, offsetMs: roundOffsetMs(m.offsetMs + by) })) };
  }
  const marks = [...offset.marks.filter((m) => m.fromMs !== fromMs), { fromMs, offsetMs: roundOffsetMs(offsetMs) }].sort((a, b) => a.fromMs - b.fromMs);
  return { baseMs: offset.baseMs, marks };
}

/** The marks as they are stored; anything unusable gives none. */
export function readMarks(json: string | null | undefined): OffsetMark[] {
  if (!json) return [];
  try {
    const value: unknown = JSON.parse(json);
    if (!Array.isArray(value)) return [];
    return value
      .filter((m): m is OffsetMark => typeof m === 'object' && m !== null && Number.isFinite(m.fromMs) && Number.isFinite(m.offsetMs))
      .map(({ fromMs, offsetMs }) => ({ fromMs, offsetMs }))
      .sort((a, b) => a.fromMs - b.fromMs);
  } catch {
    return [];
  }
}
