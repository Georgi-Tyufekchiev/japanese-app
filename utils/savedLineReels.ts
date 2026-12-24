/**
 * A saved line back in Reels (docs/songs.md 11): which of the app's songs it is from, and the line number for
 * `/reels?songId=N&line=i`.
 */
import type { FeedLine } from './reelsFeed';
import { savedStartMs, startLineByIndex } from './reelsStart';
import type { SavedLine } from './savedLines';
import type { SongOffset } from './songTiming';

/** The songs a saved line can be from: `saveSongWord` keeps the video's id, or `lrclib:<id>` for a song without one. */
export function songsOfSavedLine<T extends { lrclibId: number; videoId: string | null }>(line: Pick<SavedLine, 'sourceKind' | 'sourceRef'>, songs: readonly T[]): T[] {
  if (line.sourceKind === 'youtube') return songs.filter((s) => s.videoId === line.sourceRef);
  if (line.sourceKind === 'song') return songs.filter((s) => `lrclib:${s.lrclibId}` === line.sourceRef);
  return [];
}

const tidy = (text: string): string => text.normalize('NFC').trim();

/** A phrase is at most this many lines (`songPhrases`). */
const MOST_LINES = 3;

/** Line numbers of runs of the song's lines that read `text`: a phrase saved before the lines were joined another way. */
function runsOf(lines: readonly FeedLine[], text: string): number[] {
  const found: number[] = [];
  lines.forEach((line, from) => {
    for (let n = 1; n <= MOST_LINES; n++) {
      if (tidy(lines.slice(from, from + n).map((l) => l.text).join(' ')) === text) found.push(line.i);
    }
  });
  return found;
}

/**
 * The `line` param for a saved line: the Reels phrase with its text (else the song's own lines with it), the one whose
 * saved time is nearest `startMs` when the text comes more than once. null when the song has no such line to show.
 */
export function savedLineIndex(
  saved: Pick<SavedLine, 'text' | 'startMs'>,
  lines: readonly FeedLine[],
  phrases: readonly FeedLine[],
  offset: SongOffset | null,
): number | null {
  const text = tidy(saved.text);
  const distance = (list: readonly FeedLine[], i: number): number => {
    const ms = savedStartMs(list, list.findIndex((l) => l.i === i), offset);
    return ms === null || saved.startMs === null ? Infinity : Math.abs(ms - saved.startMs);
  };
  let list = phrases;
  let found = phrases.filter((p) => tidy(p.text) === text).map((p) => p.i);
  if (found.length === 0) {
    list = lines;
    found = runsOf(lines, text);
  }
  const shown = found.filter((i) => startLineByIndex(phrases, i) !== null);
  if (shown.length === 0) return null;
  return shown.reduce((best, i) => (distance(list, i) < distance(list, best) ? i : best));
}
