import { useLayoutEffect, type RefObject } from 'react';
import { create } from 'zustand';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { WordKnowledge } from '@/types/kanji';

/**
 * Where the learner was in Breakdown and Mined, so coming back from a grammar point or a word lands on it. Memory
 * only: nothing is stored, and a reload starts fresh.
 */
export interface BreakdownPlace {
  /** What is in the input. */
  input: string;
  result: { breakdown: SentenceBreakdown; knowledge: Map<number, WordKnowledge> } | null;
  selected: number;
  scroll: number;
}

export interface MinedPlace {
  /** ALL_LINES or a source id. */
  source: string;
  lineKey: string | null;
  /** The chosen word of the chosen line, by its index in the sentence. */
  word: number | null;
  /** The grammar patterns left open on the chosen line. */
  open: string[];
  indexScroll: number;
  detailScroll: number;
}

const newLine = { word: null, open: [], detailScroll: 0 } satisfies Partial<MinedPlace>;

export const useReading = create<{ breakdown: BreakdownPlace; mined: MinedPlace }>(() => ({
  breakdown: { input: '', result: null, selected: 0, scroll: 0 },
  mined: { source: 'all', lineKey: null, indexScroll: 0, ...newLine },
}));

export const setBreakdown = (next: Partial<BreakdownPlace>): void => useReading.setState((s) => ({ breakdown: { ...s.breakdown, ...next } }));

export const setMined = (next: Partial<MinedPlace>): void => useReading.setState((s) => ({ mined: { ...s.mined, ...next } }));

/** Another line: its word, open grammar and scroll are its own. The same line keeps them. */
export function chooseLine(lineKey: string | null): void {
  if (useReading.getState().mined.lineKey !== lineKey) setMined({ ...newLine, lineKey });
}

/** Puts a scroller back where it was once its content is there, and follows it from then on. */
export function useKeptScroll(scroller: RefObject<HTMLElement | null>, ready: boolean, read: () => number, save: (top: number) => void): void {
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !ready) return;
    el.scrollTop = read();
    const onScroll = () => save(el.scrollTop);
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
    // `read` and `save` are fresh closures each render; only the content arriving matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
}
