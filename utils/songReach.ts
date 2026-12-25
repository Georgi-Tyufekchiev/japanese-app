import type { FeedLine, SongPiece, WordKnowledge } from './reelsFeed';
import { hasJapanese } from './songLines';

/** How much of a song's vocabulary the learner knows, for the Reels list's "Easier first". Words only: not grammar or speed. Pure. */

export interface SongWords {
  /** Distinct Japanese lines with a word that is one dictionary word. */
  lines: number;
  known: number;
  /** Word occurrences that are one dictionary word, and those that may not be. */
  resolved: number;
  unresolved: number;
}

const MIN_LINES = 5;

/** What makes two lines of a song the same one: the text, however it is spaced. */
export const lineKey = (text: string): string => text.replace(/\s+/gu, '');

/** A word, or Japanese the breakdown could not identify (never counted as known). */
const isVocabulary = (piece: SongPiece): boolean => piece.kind === 'word' || (piece.kind === 'unknown' && hasJapanese(piece.surface));

export function countSongWords(lines: readonly FeedLine[], knowledge: ReadonlyMap<number, WordKnowledge>): SongWords {
  const counted: SongWords = { lines: 0, known: 0, resolved: 0, unresolved: 0 };
  // A chorus counts once, however it is spaced, or singing it again would change how hard the song looks.
  const seen = new Set<string>();
  for (const line of lines) {
    if (!line.jp) continue;
    const text = lineKey(line.text);
    if (seen.has(text)) continue;
    seen.add(text);
    const words = line.pieces.filter(isVocabulary);
    const before = counted.resolved;
    for (const { kind, wordId, uncertain } of words) {
      if (kind === 'unknown' || uncertain || wordId === null) counted.unresolved++;
      else {
        counted.resolved++;
        if (knowledge.get(wordId) === 'known') counted.known++;
      }
    }
    if (counted.resolved > before) counted.lines++;
  }
  return counted;
}

const enough = (words: SongWords): boolean => words.lines >= MIN_LINES && words.resolved > 0 && words.resolved >= words.unresolved;

/** The number on the row: of the words that are sure. null: not enough to say. */
export function percentKnown(words: SongWords): number | null {
  return enough(words) ? Math.round((100 * words.known) / words.resolved) : null;
}

/**
 * The largest share of known words first. The rank counts the doubtful words as not known, so that a song the
 * breakdown reads badly cannot look easy. Songs with not enough to say stand last, in the order given.
 */
export function easierFirst<T>(songs: readonly T[], wordsOf: (song: T) => SongWords | undefined, translated: (song: T) => boolean): T[] {
  const ranked: { song: T; words: SongWords }[] = [];
  const rest: T[] = [];
  for (const song of songs) {
    const words = wordsOf(song);
    if (words && enough(words)) ranked.push({ song, words });
    else rest.push(song);
  }
  const all = (w: SongWords) => w.resolved + w.unresolved;
  // cross-multiplied: equal shares must tie exactly
  ranked.sort((a, b) => b.words.known * all(a.words) - a.words.known * all(b.words) || Number(translated(b.song)) - Number(translated(a.song)));
  return [...ranked.map((r) => r.song), ...rest];
}
