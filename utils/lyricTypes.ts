/**
 * The shapes and limits of lyrics and subtitle files, shared by Onigi Reader (which re-exports them from
 * `reader/src/subtitles/types.ts` and `reader/src/lyrics/types.ts`) and the phone's Songs (docs/songs.md 11.3).
 */

/** Outside data is refused past these (pc-reader.md 10.2). */
export const MAX_FILE_CHARS = 5 * 1024 * 1024;
export const MAX_CUES = 10_000;
export const MAX_LINE_CHARS = 500;

/** A subtitle or lyrics file that can't be used, with a message for the learner. */
export class SubtitleError extends Error {}

/** Every parser's text goes through this: Windows line endings (constraint 3) and NFC. */
export function normalizeLine(text: string): string {
  return text.replace(/\r\n?/g, '\n').normalize('NFC');
}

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
