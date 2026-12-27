import { lineTranslation, onSavedClock, songMatchLines, type MatchLine } from '@/utils/dailyLines';
import { songsOfSavedLine } from '@/utils/savedLineReels';
import type { SavedLine } from '@/utils/savedLines';

import { getSongReviewData, type SongReviewData } from '../songReviewData';
import { listSongs } from './songs';
import { getSongTranslation, type SongTranslation } from './songTranslations';

export interface SavedEnglish {
  english: string;
  /** A learner display choice is never used for grammar or gloss evidence. */
  choice?: 'accepted' | 'manual';
  humanEnglish?: string | null;
  occurrence?: { songId: number; i: number };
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
  const read = new Map<number, { lines: MatchLine[]; translation: SongTranslation | null; choices?: SongReviewData[] }>();
  for (const line of wanted) {
    const candidates = songsOfSavedLine(line, songs);
    for (const song of candidates) {
      let own = read.get(song.id);
      if (!own) {
        own = {
          lines: onSavedClock(songMatchLines(song), song),
          translation: await getSongTranslation(song.id).catch(() => null),

        };
        read.set(song.id, own);
      }
      const english = lineTranslation(own.lines, own.translation, line.text, line.startMs);
      const times = new Map(own.lines.map((l) => [l.i, l.tMs]));
      const distance = (row: SongReviewData) => {
        const at = times.get(row.i);
        return at == null || line.startMs === null ? Infinity : Math.abs(at - line.startMs);
      };
      const choices = candidates.length === 1 && song.linesJson
        ? (own.choices ??= await getSongReviewData(song.id).catch(() => [])) : [];
      const matches = choices.filter((row) => row.text.normalize('NFC') === line.text.normalize('NFC'))
        .sort((a, b) => distance(a) - distance(b));
      const match = matches.length > 1 && distance(matches[0]) === distance(matches[1]) ? undefined : matches[0];
      const decision = match?.decision;
      const occurrence = match ? { songId: song.id, i: match.i } : undefined;
      if (decision?.text && decision.kind !== 'reset') {
        found.set(line.key, {
          english: decision.text, humanEnglish: english?.text ?? null, choice: decision.kind, occurrence,
          credit: decision.kind === 'manual' ? 'Your wording' : 'Accepted correction', url: null,
        });
        break;
      }
      if (!english) continue;
      const by = english.by === 'Pasted' ? 'pasted' : english.by;
      found.set(line.key, { english: english.text, occurrence, credit: `Translation: ${by}`, url: own.translation?.url ?? null });
      break;
    }
  }
  return found;
}

export type SavedOccurrence = Pick<SongReviewData, 'songId' | 'key' | 'i' | 'startMs' | 'title'>;

/** Detail only. Offer explicit destinations if a timestamp or a song ID couldn't disambiguate a saved line. */
export async function savedOccurrences(line: SavedLine): Promise<SavedOccurrence[]> {
  if (line.translation.trim() || (line.sourceKind !== 'youtube' && line.sourceKind !== 'song')) return [];
  const matches: SavedOccurrence[] = [];
  for (const song of songsOfSavedLine(line, await listSongs())) {
    if (!song.lrc) continue;
    const rows = await getSongReviewData(song.id);
    for (const row of rows) {
      if (row.text.normalize('NFC') !== line.text.normalize('NFC')) continue;
      const { songId, key, i, startMs, title } = row;
      matches.push({ songId, key, i, startMs, title });
    }
  }
  return matches;
}
