import { browser } from 'wxt/browser';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import { lineStandings, unreadFigures, type UnreadFigures } from '@/utils/unreadFigures';

/**
 * The lines the breakdown could not read, from what the learner watched (docs/breakdown.md 7.6): a worklist for the
 * next round of spoken-line fixes. Per source ("site:video id"), the lines with a Japanese piece no dictionary word
 * covers (not a name, a sound or a term of the show, 7.6.1, 7.6.5) or a word whose edge falls inside a morpheme (`cut`), each with why, plus the
 * lines the learner marked with "Looks wrong".
 * Subtitle text, so it stays on this PC (a cache in pcStorage.ts, never in the PC file) and is capped.
 */
export interface UnreadSource {
  /** The lines the breakdown itself found, replaced whenever the track is read again. */
  found: string[];
  /** The lines the learner marked; they stay until Clear. */
  marked: string[];
  /** Why each found line was listed (`unknown 結 界; cut 術`), for the download; missing in lists kept before 6 December 2026. */
  why?: Record<string, string>;
}

export type UnreadLines = Record<string, UnreadSource>;

export const UNREAD_KEY = 'onigi-reader:unread';
export const UNREAD_MAX_LINES = 500;
/** The source of a marked line when no video is known (the text reader, a local file). */
export const UNREAD_OTHER = 'other';

type LinePiece = SentenceBreakdown['pieces'][number];
const cut = (piece: LinePiece) => piece.kind === 'word' && piece.cut === true;

/**
 * The pieces of a line that are unread: an unknown piece of Japanese that is neither a name nor a sound (うっ, んー;
 * docs/breakdown.md 7.6.1), less those that make up a term of the show (ヒョンニム, 羂索; 7.6.5). The standing of each
 * piece is `utils/unreadFigures.ts`, which also tells a piece only carrying a label from one read with a word.
 */
function unreadPieces(line: SentenceBreakdown, terms?: ReadonlySet<string>): LinePiece[] {
  const standings = lineStandings(line, terms);
  return line.pieces.filter((_, i) => standings[i] === 'unread');
}

/**
 * The honest figures for lines: `unread` is what the list holds, `labelledOnly` the lines left with only a sound, term or
 * guessed name, and `noWord` their sum, which relabelling a piece cannot lower (docs/breakdown.md 7.6).
 */
export const lineFigures = (lines: readonly (SentenceBreakdown | null)[], terms?: ReadonlySet<string>): UnreadFigures => unreadFigures(lines, terms);

/**
 * Whether the breakdown fell short on this line: an unknown piece of Japanese (a name, a sound or a term of the show,
 * `terms`, is not one) or a cut word.
 */
export function isUnread(line: SentenceBreakdown | null, terms?: ReadonlySet<string>): boolean {
  if (!line) return false;
  return line.pieces.some(cut) || unreadPieces(line, terms).length > 0;
}

/** Why a line is unread, as the download writes it: "unknown 結 界; cut 術". */
export function unreadReason(line: SentenceBreakdown, terms?: ReadonlySet<string>): string {
  const unknown = unreadPieces(line, terms).map((piece) => piece.text);
  const cuts = line.pieces.filter(cut).map((piece) => piece.text);
  return [unknown.length > 0 ? `unknown ${unknown.join(' ')}` : '', cuts.length > 0 ? `cut ${cuts.join(' ')}` : ''].filter(Boolean).join('; ');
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
export function addTrack(store: UnreadLines, source: string, lines: readonly (SentenceBreakdown | null)[], terms?: ReadonlySet<string>): UnreadLines {
  const reasons = new Map<string, string>();
  for (const line of lines) {
    const text = line?.text.trim();
    if (line && text && isUnread(line, terms) && !reasons.has(text)) reasons.set(text, unreadReason(line, terms));
  }
  const found = [...reasons.keys()];
  const why = Object.fromEntries(reasons);
  const marked = store[source]?.marked ?? [];
  if (found.length === 0 && marked.length === 0) return without(store, source);
  return capped(touched(store, source, { found, marked, why }), source);
}

/** The store with one line marked "Looks wrong" for a source. */
export function addMarked(store: UnreadLines, source: string, text: string): UnreadLines {
  const line = text.trim();
  const current = store[source] ?? { found: [], marked: [] };
  if (!line || current.marked.includes(line)) return store;
  return capped(touched(store, source, { ...current, marked: [...current.marked, line] }), source);
}

/** Every line once with why it is listed, those marked and those met in more than one source first, for the download. */
export function unreadEntries(store: UnreadLines): { line: string; reason: string }[] {
  const seen = new Map<string, { sources: number; marked: boolean; reason: string }>();
  for (const source of Object.values(store)) {
    for (const line of source.found) {
      const was = seen.get(line);
      seen.set(line, { sources: (was?.sources ?? 0) + 1, marked: was?.marked ?? false, reason: was?.reason || source.why?.[line] || '' });
    }
    for (const line of source.marked) {
      const was = seen.get(line);
      seen.set(line, { sources: (was?.sources ?? 0) + 1, marked: true, reason: was?.reason ?? '' });
    }
  }
  return [...seen]
    .sort(([, a], [, b]) => Number(b.marked) - Number(a.marked) || b.sources - a.sources)
    .map(([line, { marked, reason }]) => ({
      line: line.replace(/\s*\n\s*/g, ' '),
      reason: [marked ? 'marked' : '', reason].filter(Boolean).join('; '),
    }));
}

/** Every line once, those marked and those met in more than one source first. */
export const unreadList = (store: UnreadLines): string[] => unreadEntries(store).map((entry) => entry.line);

export const unreadCount = (store: UnreadLines): number => unreadList(store).length;

/**
 * The file the download holds: one line each, then a tab and why it is listed ("marked", "unknown 結 界; cut 術"); a
 * line kept before the reasons were has none. `lyrics.parser-eval.js` reads it as it reads lyrics*.txt, up to the tab.
 */
export const unreadFile = (store: UnreadLines): string =>
  `${unreadEntries(store)
    .map(({ line, reason }) => (reason ? `${line}\t${reason}` : line))
    .join('\n')}\n`;

export async function readUnread(): Promise<UnreadLines> {
  try {
    const stored = (await browser.storage.local.get(UNREAD_KEY))[UNREAD_KEY] as UnreadLines | undefined;
    return stored && typeof stored === 'object' ? stored : {};
  } catch {
    return {};
  }
}

/** Notes a broken-down track's unreadable lines for `source`; storage failures are ignored (it is a convenience). */
export async function recordUnread(source: string, lines: readonly (SentenceBreakdown | null)[], terms?: ReadonlySet<string>): Promise<void> {
  try {
    await browser.storage.local.set({ [UNREAD_KEY]: addTrack(await readUnread(), source, lines, terms) });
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
