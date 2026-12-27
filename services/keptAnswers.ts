import { explainKey, groupingsOf, keptElsewhere, type LineExplanation } from '@/utils/explain';

import { getExplanation, getExplanations, listExplainedKeys } from './db/explanations';
import { loadReelSong } from './db/songImport';
import { listSongs, songListName } from './db/songs';
import { songMatchLines } from '@/utils/dailyLines';

export interface Kept {
  /** The answer for the lyric as it is. */
  exact: LineExplanation | null;
  /** Without one: answers kept when the lines were grouped otherwise, each about its own `text`. */
  others: LineExplanation[];
  /** Nothing of the lyric is left to pay for. */
  covered: boolean;
}

/** What has been paid for about the lyric `text` of the song named `title`. The one lookup of every screen. */
export async function findKept(text: string, title: string | null): Promise<Kept> {
  const exact = (await getExplanation(text, title)) ?? null;
  const nothing = { exact, others: [], covered: exact !== null };
  if (exact || title === null) return nothing;
  try {
    for (const { id } of (await listSongs()).filter((song) => songListName(song) === title)) {
      const song = await loadReelSong(id);
      if (!song) continue;
      const groupings = groupingsOf(song.lines.map((line) => line.text), text);
      if (groupings.runs.length === 0) continue;
      const kept = await getExplanations(groupings.runs.map((run) => explainKey(run.text, title)));
      const { found, covered } = keptElsewhere(groupings, title, kept);
      if (found.length) return { exact, others: found, covered };
    }
  } catch {
    // Without the song there is only the lyric's own answer.
  }
  return nothing;
}

/**
 * For a list of lines: the `explainKey` of each that has something to show, by the same rule as `findKept`. The keys and
 * the songs are read once, not per line.
 */
export async function explainedAmong(lines: readonly { text: string; sourceTitle: string }[]): Promise<Set<string>> {
  const keys = await listExplainedKeys();
  const kept = new Map([...keys].map((key) => [key, true]));
  const songs = new Map<string, string[][]>();
  for (const song of await listSongs().catch(() => [])) {
    const name = songListName(song);
    songs.set(name, [...(songs.get(name) ?? []), songMatchLines(song).map((line) => line.text)]);
  }
  const found = new Set<string>();
  for (const { text, sourceTitle } of lines) {
    const key = explainKey(text, sourceTitle || null);
    if (keys.has(key) || (songs.get(sourceTitle) ?? []).some((texts) => keptElsewhere(groupingsOf(texts, text), sourceTitle, kept).found.length > 0)) found.add(key);
  }
  return found;
}
