import { create } from 'zustand';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { WordKnowledge } from '@/types/kanji';

import type { CleanLine } from '../subtitles/clean';
import type { Cue } from '../subtitles/types';

/** Where the overlay is with the current video; shown in its badge, so a site that changed is noticed at once. */
export type OverlayStatus =
  | { kind: 'idle' }
  | { kind: 'off' }
  | { kind: 'waiting' }
  | { kind: 'no-japanese'; tracks: number }
  | { kind: 'reading'; lines: number; asr: boolean }
  | { kind: 'loaded'; lines: number; asr: boolean; words: number; known: number }
  /** No track to read, said in one line: a live stream, say. */
  | { kind: 'note'; message: string }
  | { kind: 'error'; message: string; retry?: () => void };

/** Furigana over the words not known yet (the default), over every word, or none. */
export type FuriganaMode = 'unknown' | 'all' | 'none';
export const FURIGANA_MODES: readonly FuriganaMode[] = ['unknown', 'all', 'none'];

interface OverlayState {
  status: OverlayStatus;
  /** The track's lines, cleaned: `text` is what is said (and broken down), `clean` keeps the label and sounds. */
  cues: (Cue & { clean?: CleanLine })[];
  /** Each cue's breakdown, by index; null until the track is read (or for a line that has no text). */
  lines: (SentenceBreakdown | null)[];
  /** The learner's knowledge of every word in the track (KanjiApp's new / learning / known). */
  knowledge: Record<number, WordKnowledge>;
  /** The show's own words in this track (utils/showTerms.ts): unread katakana or kanji met in two or more lines. */
  terms: ReadonlySet<string>;
  furigana: FuriganaMode;
  /** The subtitle file the learner gave for this video, with its timing correction in ms (positive: later); null = the site's own track. */
  file: { name: string; offsetMs: number } | null;
  /** The line on screen, or -1. */
  index: number;
  /**
   * The word whose popup is open: a cue and a piece of its breakdown, and where it was clicked. A song's line is both on
   * the video and in the lyrics panel; only the place that was clicked shows the card (two cards would each take a
   * press on the other as "a click elsewhere" and close it).
   */
  popup: { cue: number; piece: number; place?: 'line' | 'panel' } | null;
  /** Q: pause at the end of each line. */
  autoPause: boolean;
  /** The line being repeated, and how often it still will be (repeat.ts). */
  repeat: { cue: number; left: number } | null;
  /** W: the line hidden until the mouse is over it (for videos with Japanese burned into the picture). */
  hidden: boolean;
  /** A short note after a key (Auto-pause on), shown in the badge for a moment. */
  note: string | null;
  /** The overlay on or off for this PC (enabled.ts); null until the setting is read. */
  enabled: boolean | null;
  /** The Keys card with the video keys, under the badge. */
  keysShown: boolean;
  /** The transcript beside the video, above YouTube's recommendations; kept per PC (panelState.ts). */
  panelOpen: boolean;
  /** "Save to…" open in the word's card (X or Save to… when nothing is remembered for this show, or ▾). */
  savePicker: boolean;
  /** The line whose sentence card is open in the transcript (B, or the line's ⓘ). */
  explained: number | null;
  /** The video's English track made by people: true, false (none), null (not known yet). */
  englishTrack: boolean | null;
  /** Its lines, cleaned (subtitles/english.ts), and the English said with each Japanese line. */
  englishCues: Cue[];
  english: (string | null)[];
  /** The English line under the Japanese one (E); kept per PC, off at first. */
  englishShown: boolean;
  /** Lines mined this visit (＋ or X), by video and start time (mine.ts), with their saved line's key. */
  mined: Record<string, string>;
  /** Lines whose sound is kept (audio clips, clips/recorder.ts), by the same id, with the saved line's key. */
  clipped: Record<string, string>;
  /** The line just mined, for "Line saved · Undo" over the line for a moment. */
  minedNote: { id: string; key: string } | null;
}

/** The overlay's state, set by the site adapter and read by the overlay (one per tab). */
export const useOverlay = create<OverlayState>(() => ({
  status: { kind: 'idle' },
  cues: [],
  lines: [],
  knowledge: {},
  terms: new Set<string>(),
  furigana: 'unknown',
  file: null,
  index: -1,
  popup: null,
  autoPause: false,
  repeat: null,
  hidden: false,
  note: null,
  enabled: null,
  keysShown: false,
  panelOpen: false,
  savePicker: false,
  explained: null,
  englishTrack: null,
  englishCues: [],
  english: [],
  englishShown: false,
  mined: {},
  clipped: {},
  minedNote: null,
}));
