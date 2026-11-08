import { parseAss } from './ass';
import { decodeSubtitleBytes } from './decode';
import { parseSrt } from './srt';
import { SubtitleError, type Cue } from './types';
import { parseVtt } from './vtt';

/** What the learner may drop or choose (`.lrc` lyrics have their own panel). */
export const SUBTITLE_EXTENSIONS = ['.srt', '.vtt', '.ass', '.ssa'] as const;
export const SUBTITLE_ACCEPT = SUBTITLE_EXTENSIONS.join(',');

export const isSubtitleName = (name: string) => SUBTITLE_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext));

export type SubtitleFormat = 'vtt' | 'ass' | 'srt';

/** The format by what the file says, not its name (a `.txt` or a renamed file still works). */
export function sniffFormat(text: string): SubtitleFormat {
  const head = text.replace(/^﻿/, '').trimStart();
  if (head.startsWith('WEBVTT')) return 'vtt';
  if (/^\[(Script Info|V4\+? Styles|Events)\]/im.test(head.slice(0, 2000)) || /^\s*Dialogue\s*:/m.test(head)) return 'ass';
  return 'srt';
}

/** A subtitle file's text as lines with times; throws a `SubtitleError` with a message for the learner. */
export function parseSubtitleText(text: string): Cue[] {
  const format = sniffFormat(text);
  const cues = format === 'vtt' ? parseVtt(text) : format === 'ass' ? parseAss(text) : parseSrt(text);
  if (cues.length === 0) {
    throw new SubtitleError(
      format === 'ass' ? 'No Japanese lines were found in this subtitle file.' : 'No subtitle lines were found in this file.',
    );
  }
  return cues;
}

export const parseSubtitleBytes = (bytes: Uint8Array): Cue[] => parseSubtitleText(decodeSubtitleBytes(bytes));
