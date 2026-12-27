import { lineTranslation, onSavedClock, songMatchLines, type MatchLine } from '@/utils/dailyLines';
import { songsOfSavedLine } from '@/utils/savedLineReels';
import type { SavedLine } from '@/utils/savedLines';

import { getSongReviewData, getSongWordings, type SongReviewData } from '../songReviewData';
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

/** A saved time this close to a lyric's is that lyric: it covers the clip's lead-in and a small timing nudge. */
export const SAVED_TIME_SLACK_MS = 2000;

/**
 * The one of `items` (all of the saved line's text) that a saved time points to; undefined when it really is unclear:
 * none near enough, two as near, or no time to tell several apart.
 */
function theOne<T>(items: readonly T[], startMs: number | null, at: (item: T) => number | null | undefined): T | undefined {
  if (startMs === null || items.every((item) => at(item) == null)) return items.length === 1 ? items[0] : undefined;
  const far = (item: T) => {
    const ms = at(item);
    return ms == null ? Infinity : Math.abs(ms - startMs);
  };
  const [first, second] = [...items].sort((a, b) => far(a) - far(b));
  return first !== undefined && far(first) <= SAVED_TIME_SLACK_MS && (second === undefined || far(second) > far(first)) ? first : undefined;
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
      const choices = candidates.length === 1 && song.linesJson
        ? (own.choices ??= await getSongReviewData(song.id).catch(() => [])) : [];
      const same = (row: { text: string }) => row.text.normalize('NFC') === line.text.normalize('NFC');
      const at = (row: { i: number }) => times.get(row.i);
      const match = theOne(choices.filter(same), line.startMs, at);
      // The lines may be grouped otherwise by now: a wording made for exactly this lyric is still its wording.
      const wordings = !match && choices.length ? await getSongWordings(song.id).catch(() => []) : [];
      const decision = match?.decision ?? theOne(wordings.filter(same), line.startMs, at)?.decision;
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

/** Detail only. Explicit destinations when a timestamp or a song ID can't tell which lyric a saved line is; else none. */
export async function savedOccurrences(line: SavedLine): Promise<SavedOccurrence[]> {
  if (line.translation.trim() || (line.sourceKind !== 'youtube' && line.sourceKind !== 'song')) return [];
  const matches: (SavedOccurrence & { at: number | null | undefined })[] = [];
  for (const song of songsOfSavedLine(line, await listSongs())) {
    if (!song.lrc) continue;
    const rows = await getSongReviewData(song.id);
    const times = new Map(onSavedClock(songMatchLines(song), song).map((l) => [l.i, l.tMs]));
    for (const row of rows) {
      if (row.text.normalize('NFC') !== line.text.normalize('NFC')) continue;
      const { songId, key, i, startMs, title } = row;
      matches.push({ songId, key, i, startMs, title, at: times.get(i) });
    }
  }
  // One exact lyric: "Open in Reels" does.
  if (theOne(matches, line.startMs, (m) => m.at)) return [];
  return matches.map(({ at: _at, ...match }) => match);
}
