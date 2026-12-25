import { isHumanTranslation } from '@/utils/learningEvidence';
import { songPhrases } from '@/utils/reelsPhrases';
import { savedLineIndex, songsOfSavedLine } from '@/utils/savedLineReels';
import type { SavedLine } from '@/utils/savedLines';

import { loadReelSong } from './songImport';
import { listSongs } from './songs';
import { getSongTranslation } from './songTranslations';

export interface ReelsTarget {
  songId: number;
  line: number;
}

/** Where Reels shows a saved line, or null when its song is no longer in the library. Phrases are made as Reels makes them. */
export async function findReelsTarget(saved: SavedLine): Promise<ReelsTarget | null> {
  if (saved.sourceKind !== 'youtube' && saved.sourceKind !== 'song') return null;
  for (const { id } of songsOfSavedLine(saved, await listSongs())) {
    const song = await loadReelSong(id);
    if (!song) continue;
    const translation = await getSongTranslation(id).catch(() => null);
    const phrases = songPhrases(song.lines, translation && isHumanTranslation(translation) ? translation.lines : undefined);
    const offset = song.videoId ? { baseMs: song.offsetMs ?? 0, marks: song.offsetMarks ?? [] } : null;
    const line = savedLineIndex(saved, song.lines, phrases, offset);
    if (line !== null) return { songId: id, line };
  }
  return null;
}
