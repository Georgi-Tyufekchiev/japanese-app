import { browser } from 'wxt/browser';

import type { SentenceBreakdown } from '@/services/db/breakdown';

/**
 * The lines the breakdown could not read, from what the learner watched (docs/breakdown.md 7.6): a worklist for the
 * next round of spoken-line fixes. Per source ("site:video id"), the lines with a Japanese piece no dictionary word
 * covers or a word whose edge falls inside a morpheme (`cut`), plus the lines the learner marked with "Looks wrong".
 * Subtitle text, so it stays on this PC (a cache in pcStorage.ts, never in the PC file) and is capped.
 */
export interface UnreadSource {
  /** The lines the breakdown itself found, replaced whenever the track is read again. */
  found: string[];
  /** The lines the learner marked; they stay until Clear. */
  marked: string[];
}

export type UnreadLines = Record<string, UnreadSource>;

export const UNREAD_KEY = 'onigi-reader:unread';
export const UNREAD_MAX_LINES = 500;
/** The source of a marked line when no video is known (the text reader, a local file). */
export const UNREAD_OTHER = 'other';

const JAPANESE = /[぀-ヿ一-鿿々]/;

/** Whether the breakdown fell short on this line: an unknown piece of Japanese (a name is not one) or a cut word. */
export function isUnread(line: SentenceBreakdown | null): boolean {
  if (!line) return false;
  return line.pieces.some((piece) => (piece.kind === 'unknown' && !piece.name && JAPANESE.test(piece.text)) || (piece.kind === 'word' && piece.cut === true));
}

const count = (store: UnreadLines) => Object.values(store).reduce((total, source) => total + source.found.length + source.marked.length, 0);

/** The store with the oldest sources dropped, then the last lines of the newest, until it fits. */
function capped(store: UnreadLines, newest: string): UnreadLines {
  const next = { ...store };
  for (const key of Object.keys(next)) {
    if (count(next) <= UNREAD_MAX_LINES) break;
    if (key !== newest) delete next[key];
  }
  const over = count(next) - UNREAD_MAX_LINES;
  if (over > 0 && next[newest]) {
    const found = next[newest].found.slice(0, Math.max(0, next[newest].found.length - over));
    next[newest] = { ...next[newest], found };
  }
  return next;
}

const without = (store: UnreadLines, source: string): UnreadLines => Object.fromEntries(Object.entries(store).filter(([key]) => key !== source));

/** Puts a source last (the newest), so the cap drops the oldest first. */
const touched = (store: UnreadLines, source: string, value: UnreadSource): UnreadLines => ({ ...without(store, source), [source]: value });

/** The store with one track's unreadable lines found (a track read again replaces its own; the marked ones stay). */
export function addTrack(store: UnreadLines, source: string, lines: readonly (SentenceBreakdown | null)[]): UnreadLines {
  const found = [...new Set(lines.filter(isUnread).map((line) => (line as SentenceBreakdown).text.trim()))].filter(Boolean);
  const marked = store[source]?.marked ?? [];
  if (found.length === 0 && marked.length === 0) return without(store, source);
  return capped(touched(store, source, { found, marked }), source);
}

/** The store with one line marked "Looks wrong" for a source. */
export function addMarked(store: UnreadLines, source: string, text: string): UnreadLines {
  const line = text.trim();
  const current = store[source] ?? { found: [], marked: [] };
  if (!line || current.marked.includes(line)) return store;
  return capped(touched(store, source, { found: current.found, marked: [...current.marked, line] }), source);
}

/** Every line once, those marked and those met in more than one source first, for the download. */
export function unreadList(store: UnreadLines): string[] {
  const seen = new Map<string, { sources: number; marked: boolean }>();
  for (const source of Object.values(store)) {
    for (const line of source.found) seen.set(line, { sources: (seen.get(line)?.sources ?? 0) + 1, marked: seen.get(line)?.marked ?? false });
    for (const line of source.marked) seen.set(line, { sources: (seen.get(line)?.sources ?? 0) + 1, marked: true });
  }
  return [...seen]
    .sort(([, a], [, b]) => Number(b.marked) - Number(a.marked) || b.sources - a.sources)
    .map(([line]) => line.replace(/\s*\n\s*/g, ' '));
}

export const unreadCount = (store: UnreadLines): number => unreadList(store).length;

/** The file the download holds: one line each, which `lyrics.parser-eval.js` reads as it reads lyrics*.txt. */
export const unreadFile = (store: UnreadLines): string => `${unreadList(store).join('\n')}\n`;

export async function readUnread(): Promise<UnreadLines> {
  try {
    const stored = (await browser.storage.local.get(UNREAD_KEY))[UNREAD_KEY] as UnreadLines | undefined;
    return stored && typeof stored === 'object' ? stored : {};
  } catch {
    return {};
  }
}

/** Notes a broken-down track's unreadable lines for `source`; storage failures are ignored (it is a convenience). */
export async function recordUnread(source: string, lines: readonly (SentenceBreakdown | null)[]): Promise<void> {
  try {
    await browser.storage.local.set({ [UNREAD_KEY]: addTrack(await readUnread(), source, lines) });
  } catch {
    // Nothing to do: the list just doesn't learn from this track.
  }
}

/** Marks a line the learner says reads wrong. Resolves false when it could not be kept. */
export async function markUnread(source: string, text: string): Promise<boolean> {
  try {
    await browser.storage.local.set({ [UNREAD_KEY]: addMarked(await readUnread(), source, text) });
    return true;
  } catch {
    return false;
  }
}

export async function clearUnread(): Promise<void> {
  try {
    await browser.storage.local.remove(UNREAD_KEY);
  } catch {
    // Storage unavailable: nothing was kept anyway.
  }
}
