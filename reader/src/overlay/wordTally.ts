import { browser } from 'wxt/browser';

import type { SentenceBreakdown } from '@/services/db/breakdown';

/**
 * The words met in the learner's own videos and songs, for Study → Words → Next to learn: per word id, per source
 * ("site:video id"), how many lines it came up in. Kept in `chrome.storage.local` on this PC only (it is about what
 * this PC played, so it isn't synced), capped so it stays small. Every word is counted; which are still new is
 * decided when the list is shown, so it never goes stale.
 */
export type WordTally = Record<string, Record<string, number>>;

export const TALLY_KEY = 'onigi-reader:wordTally';
export const TALLY_MAX_WORDS = 4000;
export const TALLY_MAX_SOURCES = 30;

const sum = (sources: Record<string, number>) => Object.values(sources).reduce((total, n) => total + n, 0);

/** A word's weight: the sources it came up in first (a word of many videos beats one repeated in one), then lines. */
export function tallyScore(sources: Record<string, number>): number {
  return Object.keys(sources).length * 1000 + Math.min(999, sum(sources));
}

/** The tally with one track's words counted (a track counted again replaces its own counts). */
export function addTrack(tally: WordTally, source: string, lines: readonly (SentenceBreakdown | null)[]): WordTally {
  const counts = new Map<number, number>();
  for (const line of lines) {
    const inLine = new Set<number>();
    for (const piece of line?.pieces ?? []) if (piece.kind === 'word') inLine.add(piece.match.word.id);
    for (const id of inLine) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const next: WordTally = { ...tally };
  for (const [id, n] of counts) {
    let sources = { ...(next[id] ?? {}), [source]: n };
    if (Object.keys(sources).length > TALLY_MAX_SOURCES) {
      sources = Object.fromEntries(Object.entries(sources).sort(([, a], [, b]) => b - a).slice(0, TALLY_MAX_SOURCES));
    }
    next[id] = sources;
  }
  const ids = Object.keys(next);
  if (ids.length <= TALLY_MAX_WORDS) return next;
  const kept = ids.sort((a, b) => tallyScore(next[b]) - tallyScore(next[a])).slice(0, TALLY_MAX_WORDS);
  return Object.fromEntries(kept.map((id) => [id, next[id]]));
}

/** Word ids by weight, those `keep` accepts (e.g. still new), with how many sources and lines each came up in. */
export function rankTally(
  tally: WordTally,
  keep: (wordId: number) => boolean,
  limit: number,
): { wordId: number; sources: number; lines: number }[] {
  return Object.entries(tally)
    .map(([id, sources]) => ({ wordId: Number(id), sources: Object.keys(sources).length, lines: sum(sources), score: tallyScore(sources) }))
    .filter((entry) => keep(entry.wordId))
    .sort((a, b) => b.score - a.score || a.wordId - b.wordId)
    .slice(0, limit)
    .map(({ wordId, sources, lines }) => ({ wordId, sources, lines }));
}

export async function readTally(): Promise<WordTally> {
  try {
    const stored = (await browser.storage.local.get(TALLY_KEY))[TALLY_KEY] as WordTally | undefined;
    return stored && typeof stored === 'object' ? stored : {};
  } catch {
    return {};
  }
}

/** Counts a broken-down track's words for `source`; storage failures are ignored (it is a convenience). */
export async function recordTrack(source: string, lines: readonly (SentenceBreakdown | null)[]): Promise<void> {
  try {
    await browser.storage.local.set({ [TALLY_KEY]: addTrack(await readTally(), source, lines) });
  } catch {
    // Nothing to do: the list just doesn't learn from this track.
  }
}
