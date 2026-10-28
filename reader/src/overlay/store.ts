import { create } from 'zustand';

import type { Cue } from '../subtitles/types';

/** Where the overlay is with the current video; shown in its badge, so a site that changed is noticed at once. */
export type OverlayStatus =
  | { kind: 'idle' }
  | { kind: 'waiting' }
  | { kind: 'no-japanese'; tracks: number }
  | { kind: 'loaded'; lines: number; asr: boolean }
  | { kind: 'error'; message: string };

interface OverlayState {
  status: OverlayStatus;
  cues: Cue[];
  /** The line on screen, or -1. */
  index: number;
}

/** The overlay's state, set by the site adapter and read by the overlay (one per tab). */
export const useOverlay = create<OverlayState>(() => ({ status: { kind: 'idle' }, cues: [], index: -1 }));
