import { browser } from 'wxt/browser';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { Word, WordKnowledge } from '@/types/kanji';
import type { Piece } from '@/utils/sentence';

import { loadPanelShare } from './panelWidth';
import { useOverlay } from './store';

/** The transcript panel open or closed, for this PC (G, or Lines in the badge). */
const KEY = 'onigi-reader:panel';

export async function loadPanel(): Promise<void> {
  void loadPanelShare();
  try {
    if ((await browser.storage.local.get(KEY))[KEY] === true) useOverlay.setState({ panelOpen: true });
  } catch {
    // Storage unavailable: closed, the default.
  }
}

export function togglePanel(): void {
  const open = !useOverlay.getState().panelOpen;
  // A card open in the panel goes with it.
  useOverlay.setState(open ? { panelOpen: true } : { panelOpen: false, explained: null });
  void browser.storage.local.set({ [KEY]: open }).catch(() => undefined);
}

/** The words of a line not known yet (new or learning), each once: one of them makes the line i+1 (pc-reader.md 4.5). */
export function unknownWordIds(pieces: readonly Piece[], knowledge: Readonly<Record<number, WordKnowledge>>): number[] {
  const ids = new Set<number>();
  for (const piece of pieces) if (piece.kind === 'word' && knowledge[piece.match.word.id] !== 'known') ids.add(piece.match.word.id);
  return [...ids];
}

/** The video's words not known yet, most frequent first (then in order of first appearance), with how often. */
export function newWordsOf(
  lines: readonly (SentenceBreakdown | null)[],
  knowledge: Readonly<Record<number, WordKnowledge>>,
): { word: Word; count: number; firstLine: number }[] {
  const found = new Map<number, { word: Word; count: number; firstLine: number }>();
  lines.forEach((line, index) => {
    for (const piece of line?.pieces ?? []) {
      if (piece.kind !== 'word' || knowledge[piece.match.word.id] === 'known') continue;
      const entry = found.get(piece.match.word.id);
      if (entry) entry.count += 1;
      else found.set(piece.match.word.id, { word: piece.match.word, count: 1, firstLine: index });
    }
  });
  return [...found.values()].sort((a, b) => b.count - a.count || a.firstLine - b.firstLine);
}

/** New words shown at once; the rest behind "Show all". */
export const NEW_WORDS_SHOWN = 40;
/** After the learner scrolls a list, it stops following the video or song for a while. */
export const FOLLOW_PAUSE_MS = 5000;
/** Seeking lands a moment into the line, so the line on screen is the one asked for (and A S D's again repeats it). */
export const INTO_LINE_MS = 30;

/** From this many lines the transcript shows only the lines around now (a 20-minute episode, not a song). */
export const FOLLOW_FROM_LINES = 150;
/** Lines shown before and after the one being spoken. */
export const FOLLOW_BEFORE = 3;
export const FOLLOW_AFTER = 12;
/** Lines one click on "earlier" or "later" adds. */
export const FOLLOW_STEP = 15;

/**
 * The lines a long transcript shows, [start, end): a few before the line being spoken (or the last one spoken) and more
 * after it, widened by what the learner asked to see (`extra`), and always including the line whose card is open.
 */
export function followWindow(
  total: number,
  anchor: number,
  extra: { before: number; after: number },
  explained: number | null,
): { start: number; end: number } {
  const at = Math.min(Math.max(anchor, 0), Math.max(total - 1, 0));
  let start = Math.max(0, at - FOLLOW_BEFORE - extra.before);
  let end = Math.min(total, at + 1 + FOLLOW_AFTER + extra.after);
  if (explained !== null && explained >= 0 && explained < total) {
    start = Math.min(start, explained);
    end = Math.max(end, explained + 1);
  }
  return { start, end };
}
