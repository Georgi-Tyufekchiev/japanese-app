import { player } from '../overlay/player';
import { useLyricsActions } from './actions';
import { MAX_OFFSET_MS, offsetToStartAt } from './memory';
import { useLyrics } from './store';
import type { LyricLine } from './types';

/** The song's timing correction (positive: the lyrics come later). Shown at once, and handed to the adapter to remember. */
export function setOffset(ms: number): void {
  const offsetMs = Math.max(-MAX_OFFSET_MS, Math.min(MAX_OFFSET_MS, Math.round(ms)));
  useLyrics.setState({ offsetMs });
  useLyricsActions.getState().offset?.(offsetMs);
}

export const nudgeOffset = (deltaMs: number) => setOffset(useLyrics.getState().offsetMs + deltaMs);

/** "This line starts now": the correction that puts the line at the music's current time. */
export function syncToLine(line: LyricLine): void {
  const video = player();
  if (video) setOffset(offsetToStartAt(video.time(), line.startMs));
}
