import { parseLrc } from './lrc';
import type { ParsedLyrics } from './types';
import { MAX_FILE_CHARS, SubtitleError } from '../subtitles/types';
import type { LrclibLyrics, SongQuery } from '../sites/lrclib';

/** What the learner's own file or pasted lyrics become: an `.lrc` with times, or plain lines that don't follow the music. */
export function parseLyricsFile(text: string, durationMs?: number): ParsedLyrics {
  if (text.length > MAX_FILE_CHARS) throw new SubtitleError('That file is too large to be lyrics.');
  return parseLrc(text.replace(/^﻿/, ''), durationMs);
}

/** The message for a file or text that could not be read as lyrics. */
export const fileProblem = (e: unknown) => (e instanceof SubtitleError ? e.message : 'These lyrics could not be read.');

/**
 * The learner's corrected search: only the song they typed, with the length of the one playing (a version of the wrong
 * length is not this recording). Returns the parsed lyrics with the id of the record they came from, or null when
 * nothing fits.
 */
export async function searchCorrected(
  query: SongQuery,
  lrclib: (q: SongQuery) => Promise<LrclibLyrics | null>,
): Promise<{ parsed: ParsedLyrics; id?: number } | null> {
  const found = await lrclib(query);
  return found ? { parsed: parseLrc(found.lrc, query.durationMs || undefined), id: found.id } : null;
}
