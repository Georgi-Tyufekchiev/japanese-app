import { browser } from 'wxt/browser';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { Word, WordKnowledge } from '@/types/kanji';
import type { Piece } from '@/utils/sentence';

import { useOverlay } from './store';

/** The transcript panel open or closed, for this PC (G, or Lines in the badge). */
const KEY = 'onigi-reader:panel';

export async function loadPanel(): Promise<void> {
  try {
    if ((await browser.storage.local.get(KEY))[KEY] === true) useOverlay.setState({ panelOpen: true });
  } catch {
    // Storage unavailable: closed, the default.
  }
}

export function togglePanel(): void {
  const open = !useOverlay.getState().panelOpen;
  useOverlay.setState({ panelOpen: open });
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
