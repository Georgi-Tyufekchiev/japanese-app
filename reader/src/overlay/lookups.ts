import { browser } from 'wxt/browser';

/**
 * The words the learner opened a popup for, for Study → Words → "Looked up 3+": per word id how many times and when
 * last. Counted in the word popup itself (the one every surface shares: video, songs, local video, any page, text
 * reader). Kept in `chrome.storage.local` on this PC only, capped, like `wordTally.ts`. Which of the words are still
 * new is decided when the list is shown, so it never goes stale.
 */
export type Lookups = Record<string, { n: number; at: number }>;

export const LOOKUPS_KEY = 'onigi-reader:lookups';
/** From this many lookups a word is offered for saving. */
export const LOOKUP_MIN = 3;
/** The same word opened again within this long (a hover passing back over it) is one lookup. */
export const LOOKUP_GAP_MS = 60_000;
export const LOOKUPS_MAX_WORDS = 3000;

/** The lookups with one more for `wordId`, unless the word was looked up a moment ago. */
export function addLookup(lookups: Lookups, wordId: number, now: number): Lookups {
  const before = lookups[wordId];
  if (before && now - before.at < LOOKUP_GAP_MS) return lookups;
  const next: Lookups = { ...lookups, [wordId]: { n: (before?.n ?? 0) + 1, at: now } };
  const ids = Object.keys(next);
  if (ids.length <= LOOKUPS_MAX_WORDS) return next;
  // Past the cap the least looked up, oldest words go first.
  const kept = ids.sort((a, b) => next[b].n - next[a].n || next[b].at - next[a].at).slice(0, LOOKUPS_MAX_WORDS);
  return Object.fromEntries(kept.map((id) => [id, next[id]]));
}

/** Word ids looked up at least `min` times that `keep` accepts (e.g. still new), most looked up first. */
export function frequentLookups(
  lookups: Lookups,
  keep: (wordId: number) => boolean,
  limit: number,
  min = LOOKUP_MIN,
): { wordId: number; n: number }[] {
  return Object.entries(lookups)
    .map(([id, entry]) => ({ wordId: Number(id), n: entry.n, at: entry.at }))
    .filter((entry) => entry.n >= min && keep(entry.wordId))
    .sort((a, b) => b.n - a.n || b.at - a.at || a.wordId - b.wordId)
    .slice(0, limit)
    .map(({ wordId, n }) => ({ wordId, n }));
}

export async function readLookups(): Promise<Lookups> {
  try {
    const stored = (await browser.storage.local.get(LOOKUPS_KEY))[LOOKUPS_KEY] as Lookups | undefined;
    return stored && typeof stored === 'object' ? stored : {};
  } catch {
    return {};
  }
}

// One write at a time per page, so two quick lookups don't overwrite each other.
let writing: Promise<void> = Promise.resolve();

/** Counts a lookup of `wordId`; storage failures are ignored (it is a convenience). */
export function recordLookup(wordId: number, now = Date.now()): Promise<void> {
  writing = writing.then(async () => {
    try {
      const before = await readLookups();
      const after = addLookup(before, wordId, now);
      if (after !== before) await browser.storage.local.set({ [LOOKUPS_KEY]: after });
    } catch {
      // Nothing to do: the list just misses this lookup.
    }
  });
  return writing;
}
