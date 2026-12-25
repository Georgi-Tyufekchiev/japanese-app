import { create } from 'zustand';

import type { LyricLine, LyricsTiming } from './types';

/** Where the lyrics came from: shown in the panel, and what the adapter may offer to change (S3, S4). */
export type LyricsSource = 'apple' | 'lrclib' | 'youtube' | 'file';

export interface SongInfo {
  title: string;
  artist: string;
  source: LyricsSource;
  /** The LRCLIB record the lyrics on screen came from (only with `source: 'lrclib'`). */
  lrclibId?: number;
}

interface LyricsState {
  song: SongInfo | null;
  /** The lyrics as the source gave them; `offsetMs` is applied when the clock is read, not to these. */
  lines: LyricLine[];
  timing: LyricsTiming;
  /** The song's timing correction in ms (positive: the lyrics come later), remembered per song by the adapter. */
  offsetMs: number;
  /** The line in Latin letters under the Japanese one (R); kept per PC by the adapter. */
  romajiShown: boolean;
}

/** The lyrics shown now (one per tab); the overlay store (overlay/store.ts) holds their breakdown and the words' state. */
export const useLyrics = create<LyricsState>(() => ({
  song: null,
  lines: [],
  timing: 'None',
  offsetMs: 0,
  romajiShown: false,
}));
