import { useLayoutEffect, useRef } from 'react';

/** Where the pane takes the list's place (words.css uses the same width). */
const NARROW = '(max-width: 1250px)';

/**
 * A list with a detail pane: closing the pane puts focus back on its row and, in a narrow window where the pane had
 * taken the list's place, the list back where it was scrolled to. Returns the ref for the page's root.
 */
export function usePaneReturn(open: string | null, selectorFor: (key: string) => string) {
  const root = useRef<HTMLDivElement>(null);
  const top = useRef(0);
  const last = useRef<string | null>(null);

  // While the list is alone on the page, where it is scrolled to. A layout effect: gone before the pane can move it.
  useLayoutEffect(() => {
    const main = root.current?.closest('.main');
    if (open !== null || !main) return;
    const keep = () => {
      top.current = main.scrollTop;
    };
    main.addEventListener('scroll', keep, { passive: true });
    return () => main.removeEventListener('scroll', keep);
  }, [open]);

  useLayoutEffect(() => {
    const main = root.current?.closest('.main');
    const before = last.current;
    last.current = open;
    const narrow = window.matchMedia(NARROW).matches;
    if (open !== null) {
      if (before === null && narrow && main) main.scrollTop = 0;
      return;
    }
    if (before === null) return;
    if (narrow && main) main.scrollTop = top.current;
    // Only when focus went with the pane: a click elsewhere keeps its own. Where the list changed width, the row is kept in sight.
    if (document.activeElement === document.body) root.current?.querySelector<HTMLElement>(selectorFor(before))?.focus({ preventScroll: narrow });
  }, [open, selectorFor]);

  return root;
}
