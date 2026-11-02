import { SubtitleError } from '../subtitles/types';

/** One timed piece of a line: a syllable group from Apple Music's TTML, or a word from an enhanced LRC. */
export interface LyricWord {
  startMs: number;
  endMs: number;
  /** What is sung; a space after it belongs to it, so the words of a line join into the line's text. */
  text: string;
  /** The same sound in Latin letters, when the source gives them (Apple's `ja-Latn` transliteration). */
  romaji?: string;
}

/** One line of lyrics with its times in the song (docs/pc-reader.md 4.6). Times are ms, as in a subtitle `Cue`. */
export interface LyricLine {
  startMs: number;
  endMs: number;
  text: string;
  /** Per-word timing, when the source has it: `words.map(w => w.text).join('')` is `text`. */
  words?: LyricWord[];
  /** The whole line in Latin letters, when the source gives it. */
  romaji?: string;
  /** Background voices sung beside the line (Apple's `x-bg`): shown, but not part of `text`. */
  background?: string;
  /** The line's English, when the source has it (Apple's translations). */
  translation?: string;
  /** Verse, Chorus, … (Apple's `songPart`). */
  part?: string;
  /** Who sings (`v1`, `v2`), when there are several singers. */
  agent?: string;
}

/** `Word`: every line has timed words; `Line`: lines are timed; `None`: plain text that doesn't follow the music. */
export type LyricsTiming = 'Word' | 'Line' | 'None';

export interface ParsedLyrics {
  lines: LyricLine[];
  timing: LyricsTiming;
  /** The language the file says (`ja`), if it does. */
  language?: string;
  /** Songwriters, when the file lists them. */
  songwriters?: string[];
}

/** Lyrics that can't be used, with a message for the learner. */
export class LyricsError extends SubtitleError {}
