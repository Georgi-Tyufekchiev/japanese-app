import type { Knowledge } from '@/utils/reelsFeed';
import { songTitleOnly } from '@/utils/reelsView';
import { pickSongPatternLines, type PatternSong, type SongPatternLine } from '@/utils/songPatternLines';

import { getSongReviewData } from '../songReviewData';
import { getDatabase } from './connection';
import { currentDictVersion, loadReelSong } from './songImport';
import { getWordCosts } from './songGlosses';
import { getSongHints } from './songHints';
import { listSongs } from './songs';
import { getSongTranslation } from './songTranslations';
import { getWordKnowledge } from './wordStates';

/** Enough songs to choose from; a common pattern is in nearly all of them. */
const SONGS_PER_PATTERN = 12;

/**
 * Lines of the learner's songs with these grammar patterns, the nearest to the learner first (`pickSongPatternLines`).
 * Only songs broken down by this version of the app: Reels makes the others again when it opens.
 */
export async function getSongPatternLines(patternIds: readonly string[], lesson: number): Promise<SongPatternLine[]> {
  if (patternIds.length === 0 || (await listSongs()).length === 0) return [];
  const version = await currentDictVersion();
  const ids = new Set<number>();
  for (const pattern of patternIds) {
    const rows = await getDatabase().getAllAsync<{ id: number }>(
      // Other songs come first in another lesson, so the same few do not fill every page.
      'SELECT id FROM songs WHERE dict_version = ? AND instr(lines_json, ?) > 0 ORDER BY (id * 31 + ? * 17) % 101, id LIMIT ?',
      version,
      JSON.stringify(pattern),
      lesson,
      SONGS_PER_PATTERN,
    );
    rows.forEach((r) => ids.add(r.id));
  }
  const songs: PatternSong[] = [];
  for (const id of ids) {
    const song = await loadReelSong(id);
    if (!song) continue;
    const translation = await getSongTranslation(id).catch(() => null);
    const hints = await getSongHints(id).catch(() => null);
    const choices = new Map<number, { text: string; japanese: string; by: 'manual' | 'accepted' }>();
    for (const row of await getSongReviewData(id, song).catch(() => [])) {
      const d = row.decision;
      if (d?.text && d.kind !== 'reset') choices.set(row.i, { text: d.text, japanese: row.text, by: d.kind });
    }
    songs.push({
      choices,
      slug: song.slug,
      lines: song.lines,
      artist: song.artist,
      title: songTitleOnly(song.artist, song.title),
      ...(translation ? { translation: { lines: translation.lines, source: translation.source } } : {}),
      ...(hints ? { hints: hints.lines } : {}),
    });
  }
  const words = [...new Set(songs.flatMap((s) => s.lines.flatMap((l) => l.pieces.flatMap((p) => (p.wordId == null ? [] : [p.wordId])))))];
  const [knowledge, costs]: [Knowledge, Awaited<ReturnType<typeof getWordCosts>>] = await Promise.all([getWordKnowledge(words), getWordCosts(words)]);
  return pickSongPatternLines(songs, patternIds, knowledge, { costs, lesson });
}
