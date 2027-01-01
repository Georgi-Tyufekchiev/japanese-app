import { useEffect, useRef } from 'react';

/**
 * Where the sentence pages were, for this tab: Back from Grammar, Words or Kanji returns to the same sentence, word and
 * scroll position. Memory only, nothing is stored.
 */
export const sessionMemory: {
  breakdown: { text: string; selected: number } | null;
  mined: { source: string; line: string | null; word: { key: string; index: number } | null };
  scroll: Record<string, number>;
} = { breakdown: null, mined: { source: 'all', line: null, word: null }, scroll: {} };

/** Puts the main pane back where `page` left it, once its content is there (`ready`), then keeps following it. */
export function useKeptScroll(page: string, ready: boolean): void {
  const restored = useRef(false);
  useEffect(() => {
    const main = document.querySelector('.main');
    if (!main || !ready) return;
    if (!restored.current) {
      restored.current = true;
      main.scrollTop = sessionMemory.scroll[page] ?? 0;
    }
    const keep = () => {
      sessionMemory.scroll[page] = main.scrollTop;
    };
    main.addEventListener('scroll', keep, { passive: true });
    return () => main.removeEventListener('scroll', keep);
  }, [page, ready]);
}
