import type { FuriganaPart, LearnEntry } from './reelsFeed';
import { glossLabel } from './reelsView';

/**
 * The rows of the Words sheet (docs/songs.md 11): My words that occur in the learner's songs, one row each. A word saved
 * anywhere in the app counts (Reels reads the same My words everything else does); a word with only a flashcard, not in
 * My words, does not (its x would have nothing to take out).
 */

export interface WordRow {
  wordId: number;
  surface: string;
  reading: string | null;
  furigana: FuriganaPart[];
  /** The whole gloss as the dictionary gives it. */
  gloss: string;
  songTitle: string;
  /** The song and the line the play button goes to. */
  slug: string;
  key: string;
  lineText: string;
  /** How often it was met again, 0..3. */
  pips: number;
  /** Its last question was answered right at the first try. */
  recognised: boolean;
  /** Where the word was found (the play button makes a card of it). */
  entry: LearnEntry;
}

export function wordRows(
  entries: readonly LearnEntry[],
  mine: ReadonlySet<number>,
  songTitles: Readonly<Record<string, string>>,
  meets: ReadonlyMap<number, number>,
  recognised: ReadonlySet<number>,
): WordRow[] {
  return entries
    .filter((entry) => mine.has(entry.wordId))
    .map((entry) => ({
      wordId: entry.wordId,
      surface: entry.piece.surface,
      reading: entry.piece.reading && entry.piece.reading !== entry.piece.surface ? entry.piece.reading : null,
      furigana: entry.piece.furigana,
      gloss: entry.piece.gloss ?? '',
      songTitle: songTitles[entry.slug] ?? '',
      slug: entry.slug,
      key: entry.key,
      lineText: entry.line.text,
      pips: Math.max(0, Math.min(3, meets.get(entry.wordId) ?? 0)),
      recognised: recognised.has(entry.wordId),
      entry,
    }));
}

/** What VoiceOver says for a row. */
export function rowLabel(row: WordRow): string {
  return [row.surface, row.reading, glossLabel(row.gloss), row.songTitle, `met ${row.pips} of 3 times`, row.recognised ? 'recognised' : null].filter(Boolean).join(', ');
}
