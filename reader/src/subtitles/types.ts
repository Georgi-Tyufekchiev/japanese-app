/** One subtitle line with its times in the video (docs/pc-reader.md 6.5). */
export interface Cue {
  startMs: number;
  endMs: number;
  text: string;
  /** Readings the file gives for part of the text (Netflix ruby, 漢字(かんじ)), as offsets into `text`. */
  ruby?: { start: number; end: number; reading: string }[];
}

// The limits, `SubtitleError` and `normalizeLine` live in shared code (the phone's Songs use them too).
export { MAX_CUES, MAX_FILE_CHARS, MAX_LINE_CHARS, SubtitleError, normalizeLine } from '@/utils/lyricTypes';
