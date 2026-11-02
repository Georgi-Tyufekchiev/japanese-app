import type { LyricLine } from './types';

const letters = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** The line's romaji, or null when there is none worth showing: an English line's "romaji" only repeats it. */
export function romajiOf(lyric: LyricLine): string | null {
  if (!lyric.romaji) return null;
  return letters(lyric.romaji) === letters(lyric.text) ? null : lyric.romaji;
}
