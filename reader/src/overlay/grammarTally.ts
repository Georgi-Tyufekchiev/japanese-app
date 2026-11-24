import { browser } from 'wxt/browser';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { GrammarPattern } from '@/utils/grammarPatterns';

/**
 * The grammar met in the learner's own videos and songs, for Study → Grammar → "From your videos": per pattern id, per
 * source ("site:video id") how many lines it came up in, and how many times its refresher was opened over a video.
 * Kept in `chrome.storage.local` on this PC only and carried by the PC file, capped, like `wordTally.ts` and `lookups.ts`.
 * Which patterns exist is decided when the list is shown, so it never goes stale.
 */
export interface GrammarEntry {
  /** Lines the pattern came up in, per source. */
  met: Record<string, number>;
  /** Times its refresher was opened. */
  opened: number;
  /** When it was last opened (0: never). */
  at: number;
}
export type GrammarTally = Record<string, GrammarEntry>;

export const GRAMMAR_TALLY_KEY = 'onigi-reader:grammarTally';
export const GRAMMAR_MAX_SOURCES = 30;
export const GRAMMAR_MAX_PATTERNS = 1000;
/** The same refresher opened again within this long (a button pressed twice) is one open. */
export const GRAMMAR_OPEN_GAP_MS = 60_000;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const count = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1;

/** The lines a pattern came up in over all its sources. */
export const timesMet = (entry: GrammarEntry): number => Object.values(entry.met).reduce((total, n) => total + n, 0);

/** The tally as stored or read from a file: damaged entries are dropped, a value that is not a tally throws. */
export function parseGrammarTally(raw: unknown): GrammarTally {
  if (!isRecord(raw)) throw new Error('not a tally of grammar');
  const out: GrammarTally = {};
  for (const [id, value] of Object.entries(raw)) {
    if (!/^[\w-]{1,80}$/.test(id) || !isRecord(value)) continue;
    const met: Record<string, number> = {};
    if (isRecord(value.met)) for (const [source, n] of Object.entries(value.met)) if (count(n) && source.length <= 200) met[source] = n;
    const opened = count(value.opened) ? value.opened : 0;
    const at = typeof value.at === 'number' && Number.isFinite(value.at) && value.at > 0 ? value.at : 0;
    if (Object.keys(met).length > 0 || opened > 0) out[id] = { met, opened, at };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Counting a track's lines, in idle time
// ---------------------------------------------------------------------------

/** The patterns of a line's pieces: `patternsInLine` (utils/grammarPatterns.ts), passed in so the tests can count the calls. */
export type PatternsOf = (pieces: SentenceBreakdown['pieces']) => readonly Pick<GrammarPattern, 'id'>[];

/** How long one slice of work may run before the page gets the thread back. */
const SLICE_MS = 8;

/** Gives the page a turn: the next idle moment, or the next task where there is no idle callback (tests). */
const idle = (): Promise<void> =>
  new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 1000 });
    else setTimeout(resolve, 0);
  });

/** Per pattern id, the lines of a track it came up in (once per line), worked out in slices of `SLICE_MS`. */
export async function countTrack(lines: readonly (SentenceBreakdown | null)[], patternsOf: PatternsOf, now = () => performance.now()): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  let sliceStart = now();
  for (const line of lines) {
    if (line) for (const pattern of new Set(patternsOf(line.pieces).map((p) => p.id))) counts.set(pattern, (counts.get(pattern) ?? 0) + 1);
    if (now() - sliceStart >= SLICE_MS) {
      await idle();
      sliceStart = now();
    }
  }
  return counts;
}

// ---------------------------------------------------------------------------
// Changing the tally (pure)
// ---------------------------------------------------------------------------

/** The weakest patterns go first past the cap: the least met, then the least opened. */
const weight = (entry: GrammarEntry) => timesMet(entry) * 1000 + Math.min(999, entry.opened);

function capPatterns(tally: GrammarTally): GrammarTally {
  const ids = Object.keys(tally);
  if (ids.length <= GRAMMAR_MAX_PATTERNS) return tally;
  const kept = ids.sort((a, b) => weight(tally[b]) - weight(tally[a]) || (a < b ? -1 : 1)).slice(0, GRAMMAR_MAX_PATTERNS);
  return Object.fromEntries(kept.map((id) => [id, tally[id]]));
}

/** The tally with one track's counts in (a track counted again replaces its own counts). */
export function addMet(tally: GrammarTally, source: string, counts: ReadonlyMap<string, number>): GrammarTally {
  if (counts.size === 0) return tally;
  const next: GrammarTally = { ...tally };
  for (const [id, n] of counts) {
    const before = next[id] ?? { met: {}, opened: 0, at: 0 };
    let met = { ...before.met, [source]: n };
    if (Object.keys(met).length > GRAMMAR_MAX_SOURCES) {
      met = Object.fromEntries(Object.entries(met).sort(([, a], [, b]) => b - a).slice(0, GRAMMAR_MAX_SOURCES));
    }
    next[id] = { ...before, met };
  }
  return capPatterns(next);
}

/** The tally with one more open of `id`, unless it was opened a moment ago. */
export function addOpen(tally: GrammarTally, id: string, now: number): GrammarTally {
  const before = tally[id];
  if (before && before.at > 0 && now - before.at < GRAMMAR_OPEN_GAP_MS) return tally;
  return capPatterns({ ...tally, [id]: { met: before?.met ?? {}, opened: (before?.opened ?? 0) + 1, at: now } });
}

export interface GrammarRank {
  id: string;
  met: number;
  opened: number;
}

/** Patterns met or opened, the most met first, then the most opened; those `keep` accepts (they still exist). */
export function rankGrammar(tally: GrammarTally, keep: (id: string) => boolean = () => true): GrammarRank[] {
  return Object.entries(tally)
    .filter(([id]) => keep(id))
    .map(([id, entry]) => ({ id, met: timesMet(entry), opened: entry.opened }))
    .filter((rank) => rank.met > 0 || rank.opened > 0)
    .sort((a, b) => b.met - a.met || b.opened - a.opened || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

export async function readGrammarTally(): Promise<GrammarTally> {
  try {
    return parseGrammarTally((await browser.storage.local.get(GRAMMAR_TALLY_KEY))[GRAMMAR_TALLY_KEY] ?? {});
  } catch {
    return {};
  }
}

// One write at a time per page, so a track's counts and an open don't overwrite each other.
let writing: Promise<void> = Promise.resolve();

function update(change: (tally: GrammarTally) => GrammarTally): Promise<void> {
  writing = writing.then(async () => {
    try {
      const before = await readGrammarTally();
      const after = change(before);
      if (after !== before) await browser.storage.local.set({ [GRAMMAR_TALLY_KEY]: after });
    } catch {
      // Nothing to do: the order just misses this.
    }
  });
  return writing;
}

/** Counts a broken-down track's grammar for `source`, in idle slices; storage failures are ignored (it is a convenience). */
export async function recordGrammarTrack(source: string, lines: readonly (SentenceBreakdown | null)[], patternsOf: PatternsOf): Promise<void> {
  try {
    const counts = await countTrack(lines, patternsOf);
    await update((tally) => addMet(tally, source, counts));
  } catch {
    // Nothing to do: the order just doesn't learn from this track.
  }
}

/** Counts an open of a pattern's refresher, as `lookups.ts` counts a popup. */
export function recordGrammarOpen(patternId: string, now = Date.now()): Promise<void> {
  return update((tally) => addOpen(tally, patternId, now));
}
