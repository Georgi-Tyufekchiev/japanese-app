import { create } from 'zustand';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { WordKnowledge } from '@/types/kanji';

import type { Cue } from '../subtitles/types';

/** Where the overlay is with the current video; shown in its badge, so a site that changed is noticed at once. */
export type OverlayStatus =
  | { kind: 'idle' }
  | { kind: 'waiting' }
  | { kind: 'no-japanese'; tracks: number }
  | { kind: 'reading'; lines: number; asr: boolean }
  | { kind: 'loaded'; lines: number; asr: boolean; words: number; known: number }
  | { kind: 'error'; message: string };

/** Furigana over the words not known yet (the default), over every word, or none. */
export type FuriganaMode = 'unknown' | 'all' | 'none';
export const FURIGANA_MODES: readonly FuriganaMode[] = ['unknown', 'all', 'none'];

interface OverlayState {
  status: OverlayStatus;
  cues: Cue[];
  /** Each cue's breakdown, by index; null until the track is read (or for a line that has no text). */
  lines: (SentenceBreakdown | null)[];
  /** The learner's knowledge of every word in the track (KanjiApp's new / learning / known). */
  knowledge: Record<number, WordKnowledge>;
  furigana: FuriganaMode;
  /** The line on screen, or -1. */
  index: number;
  /** The word whose popup is open: a cue and a piece of its breakdown. */
  popup: { cue: number; piece: number } | null;
}

/** The overlay's state, set by the site adapter and read by the overlay (one per tab). */
export const useOverlay = create<OverlayState>(() => ({
  status: { kind: 'idle' },
  cues: [],
  lines: [],
  knowledge: {},
  furigana: 'unknown',
  index: -1,
  popup: null,
}));
