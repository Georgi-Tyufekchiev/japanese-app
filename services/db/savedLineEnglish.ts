import { lineTranslation, onSavedClock, songMatchLines, type MatchLine } from '@/utils/dailyLines';
import { songsOfSavedLine } from '@/utils/savedLineReels';
import type { SavedLine } from '@/utils/savedLines';

import { listSongs } from './songs';
import { getSongTranslation, type SongTranslation } from './songTranslations';

export interface SavedEnglish {
  english: string;
  /** "Translation: LyricsTranslate", with the page when it is known (docs/songs.md 14). */
  credit: string;
  url: string | null;
}

/**
 * The song's human English for saved lines that have none (a line saved in Reels), by line key. Read-only, and only for
 * showing: the translation is device-local, so it is never written into the saved line, a backup or a sync. Never the
 * machine's or the PC's. Each song is read once a call.
 */
export async function savedLineEnglish(lines: readonly SavedLine[]): Promise<Map<string, SavedEnglish>> {
  const found = new Map<string, SavedEnglish>();
  const wanted = lines.filter((l) => !l.translation.trim() && (l.sourceKind === 'youtube' || l.sourceKind === 'song'));
  if (wanted.length === 0) return found;
  const songs = await listSongs();
  const read = new Map<number, { lines: MatchLine[]; translation: SongTranslation | null }>();
  for (const line of wanted) {
    for (const song of songsOfSavedLine(line, songs)) {
      let own = read.get(song.id);
      if (!own) {
        own = { lines: onSavedClock(songMatchLines(song), song), translation: await getSongTranslation(song.id).catch(() => null) };
        read.set(song.id, own);
      }
      const english = lineTranslation(own.lines, own.translation, line.text, line.startMs);
      if (!english) continue;
      const by = english.by === 'Pasted' ? 'pasted' : english.by;
      found.set(line.key, { english: english.text, credit: `Translation: ${by}`, url: own.translation?.url ?? null });
      break;
    }
  }
  return found;
}
