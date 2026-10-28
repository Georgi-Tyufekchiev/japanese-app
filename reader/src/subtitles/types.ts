/** One subtitle line with its times in the video (docs/pc-reader.md 6.5). */
export interface Cue {
  startMs: number;
  endMs: number;
  text: string;
  /** Readings the file gives for part of the text (Netflix ruby, 漢字(かんじ)), as offsets into `text`. */
  ruby?: { start: number; end: number; reading: string }[];
}

/** Outside data is refused past these (pc-reader.md 10.2). */
export const MAX_FILE_CHARS = 5 * 1024 * 1024;
export const MAX_CUES = 10_000;
export const MAX_LINE_CHARS = 500;

/** A subtitle file that can't be used, with a message for the learner. */
export class SubtitleError extends Error {}

/** Every parser's text goes through this: Windows line endings (constraint 3) and NFC. */
export function normalizeLine(text: string): string {
  return text.replace(/\r\n?/g, '\n').normalize('NFC');
}
