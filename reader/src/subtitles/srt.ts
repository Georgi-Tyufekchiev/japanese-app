import { parseTimedBlocks } from './common';
import { MAX_FILE_CHARS, SubtitleError, normalizeLine, type Cue } from './types';

/**
 * SubRip (`.srt`): blocks of an optional number, a timing line `00:00:01,000 --> 00:00:03,500` and the text.
 * Positioning tags like {\an8} and HTML tags (<i>, <font>) are dropped; blocks without a timing line are skipped.
 */
export function parseSrt(text: string): Cue[] {
  if (text.length > MAX_FILE_CHARS) throw new SubtitleError('This subtitle file is too large.');
  return parseTimedBlocks(normalizeLine(text), { stripBraces: true });
}
