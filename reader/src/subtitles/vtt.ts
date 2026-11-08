import { parseTimedBlocks } from './common';
import { MAX_FILE_CHARS, SubtitleError, normalizeLine, type Cue } from './types';

/**
 * WebVTT (`.vtt`): a `WEBVTT` header, then blocks of an optional id, a timing line (hours optional, cue settings
 * after the end time) and the text, whose tags (<c.red>, <v Speaker>, <00:01.500> word times) are dropped.
 */
export function parseVtt(text: string): Cue[] {
  if (text.length > MAX_FILE_CHARS) throw new SubtitleError('This subtitle file is too large.');
  return parseTimedBlocks(normalizeLine(text));
}
