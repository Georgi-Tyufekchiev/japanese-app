import type { SongPiece } from '@/utils/reelsFeed';
import { fitLineGlosses } from '@/utils/fittingGloss';
import { wordCost, type WordCost } from '@/utils/reelsLoop';

import { getDatabase } from './connection';
import type { ReelSong } from './songImport';

/** Every meaning of these words, sense by sense, as the dictionary has them. */
async function getSenses(ids: readonly number[]): Promise<Map<number, string[][]>> {
  const rows = await getDatabase().getAllAsync<{ id: number; senses: string }>('SELECT id, senses FROM words WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids));
  return new Map(rows.map((row) => [row.id, (JSON.parse(row.senses) as { glosses: string[] }[]).map((s) => s.glosses)]));
}

const idsOf = (pieces: readonly SongPiece[]): number[] => pieces.flatMap((p) => (p.kind === 'word' && p.wordId != null ? [p.wordId] : []));

/**
 * The songs with each word's meaning as its line uses it (`utils/fittingGloss.ts`); `lines` gives a song's translation. A
 * failure leaves the songs as they are: the dictionary's first meaning is what they had.
 */
export async function withFittingGlosses(songs: readonly ReelSong[], lines: (song: ReelSong) => Readonly<Record<number, string>> | undefined): Promise<ReelSong[]> {
  const translated = songs.filter((s) => lines(s));
  if (translated.length === 0) return [...songs];
  try {
    const senses = await getSenses([...new Set(translated.flatMap((s) => s.lines.flatMap((l) => idsOf(l.pieces))))]);
    return songs.map((song) => {
      const own = lines(song);
      return own ? { ...song, lines: fitLineGlosses(song.lines, own, senses) } : song;
    });
  } catch {
    return [...songs];
  }
}

/** What each word costs to learn now (`wordCost`): Reels bring the useful ones first. Empty when it cannot be read. */
export async function getWordCosts(ids: readonly number[]): Promise<Map<number, WordCost>> {
  try {
    const rows = await getDatabase().getAllAsync<{ id: number; level: number | null; usage: number | null }>(
      'SELECT id, vocab_jlpt AS level, usage FROM words WHERE id IN (SELECT value FROM json_each(?))',
      JSON.stringify(ids),
    );
    return new Map(rows.map((row) => [row.id, wordCost(row.level, row.usage)]));
  } catch {
    return new Map();
  }
}
