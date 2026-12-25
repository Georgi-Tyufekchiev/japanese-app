import { songLinesFromParsed } from '@/utils/songLines';

import { contextKey, sha256Json, songKey } from './keys';

/**
 * Which rows of a song want English from the AI, each with the window it is read in
 * (docs/batch-c-song-translation.md C1). Windows are built from every row first and rows are skipped afterwards, so a
 * neighbour is always the line beside, never a more distant one.
 */

/** One row as the page shows it, in order. `uncertain`: the source's English may belong to this row too. */
export interface SongRow {
  text: string;
  english: string | null;
  alignment: 'own' | 'uncertain';
}

export interface SongWindow {
  previous: string | null;
  target: string;
  next: string | null;
}

export type SkipReason = 'covered' | 'uncertain-alignment' | 'empty' | 'not-japanese' | 'overlong';

export interface Occurrence {
  index: number;
  context: string;
  window: SongWindow;
  skip: SkipReason | null;
}

export interface SongPlan {
  songKey: string;
  coverage: string;
  occurrences: Occurrence[];
}

export const ALIGNMENT_VERSION = 1;
/** A window with a longer line is refused rather than cut. */
export const MAX_WINDOW_LINE = 200;

/** The phone's own rule (credits are not sung either). */
const isJapanese = (text: string) => songLinesFromParsed({ lines: [{ startMs: 0, endMs: 0, text }], timing: 'None' })[0]?.jp === true;

function skipReason(row: SongRow, window: SongWindow): SkipReason | null {
  if (row.english?.trim()) return 'covered';
  if (row.alignment === 'uncertain') return 'uncertain-alignment';
  if (!window.target.trim()) return 'empty';
  if (!isJapanese(window.target)) return 'not-japanese';
  if ([window.previous, window.target, window.next].some((t) => t !== null && t.length > MAX_WINDOW_LINE)) return 'overlong';
  return null;
}

export async function planSong(source: string, rows: readonly SongRow[]): Promise<SongPlan> {
  const texts = rows.map((r) => r.text.normalize('NFC'));
  const occurrences = await Promise.all(
    rows.map(async (row, index): Promise<Occurrence> => {
      const window = { previous: texts[index - 1] ?? null, target: texts[index], next: texts[index + 1] ?? null };
      return { index, context: await contextKey(texts, index), window, skip: skipReason(row, window) };
    }),
  );
  // Which rows have English of their own (or may have): a change here makes a prepared result out of date.
  const covered = await Promise.all(
    rows.map(async (r) => {
      const english = r.english?.normalize('NFC').trim();
      if (english) return sha256Json(english);
      return r.alignment === 'uncertain' ? 'uncertain' : null;
    }),
  );
  return { songKey: await songKey(source, texts), coverage: await sha256Json(['jp-coverage-v1', covered]), occurrences };
}
