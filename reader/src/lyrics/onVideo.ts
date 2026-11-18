import type { LyricsSource } from './store';
import type { LyricsTiming } from './types';

/** The choice "On the video" in the lyrics panel (docs/pc-reader.md 4.6): kept for this PC, in the PC file; on at first. */
export const LYRICS_ON_VIDEO_KEY = 'onigi-reader:lyrics-on-video';

/** The kept value (anything that is not a boolean is the first choice: on). */
export const readLineOnVideo = (value: unknown): boolean => (typeof value === 'boolean' ? value : true);

export interface LineOnVideoInput {
  /** Whether lyrics are loaded, and where they came from (Apple Music has no picture). */
  song: { source: LyricsSource } | null;
  timing: LyricsTiming;
  /** The learner's choice. */
  preference: boolean;
  /** The full-screen lyrics are over the video: a line under them would say the same thing twice. */
  fullPanelShown: boolean;
}

/**
 * Whether the line being sung shows over the video like a caption: lyrics with times (word or line) on a site with a
 * picture, when the learner has not turned it off and the large full-screen lyrics are not already there. Lyrics with
 * no times do not follow the music, so there is no current line to show.
 */
export function lineOnVideoShown({ song, timing, preference, fullPanelShown }: LineOnVideoInput): boolean {
  return song !== null && song.source !== 'apple' && timing !== 'None' && preference && !fullPanelShown;
}
