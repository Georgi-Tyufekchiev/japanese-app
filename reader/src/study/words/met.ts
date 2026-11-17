import type { Lookups } from '../../overlay/lookups';
import type { WordTally } from '../../overlay/wordTally';
import { sourceLabel } from '../../stats/watchLog';

/** Where a word came up in the learner's own watching and reading (docs/pc-redesign.md P5, F13): all of it kept already. */
export interface MetWhere {
  /** The videos, songs and texts the word came up in, the one with the most lines first. */
  sources: { key: string; label: string; lines: number }[];
  /** In all, how many lines. */
  lines: number;
  /** How many times its popup was opened (0 = never), and when last (epoch ms). */
  lookups: number;
  lastLookup: number | null;
}

/** What the overlay's tally and lookup counts say about one word. Titles come from the watch log (`stats/watchLog.ts`). */
export function whereMet(wordId: number, tally: WordTally, lookups: Lookups, titles: ReadonlyMap<string, string>): MetWhere {
  const counts = tally[wordId] ?? {};
  const sources = Object.entries(counts)
    .map(([key, lines]) => ({ key, label: sourceLabel(titles, key), lines }))
    .sort((a, b) => b.lines - a.lines || a.label.localeCompare(b.label));
  const looked = lookups[wordId];
  return {
    sources,
    lines: sources.reduce((total, s) => total + s.lines, 0),
    lookups: looked?.n ?? 0,
    lastLookup: looked?.at ?? null,
  };
}
