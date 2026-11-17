import { useLayoutEffect, useRef, useState, type DependencyList } from 'react';

/** The canvas never grows past this: a large monitor would make strokes too long to write comfortably. */
const MAX_CANVAS = 760;
const MIN_CANVAS = 240;
/** A session that has the whole window (P6) lets it grow to the height left under the tools (F5: about 1,150 px at 1440). */
export const SESSION_CANVAS = 1150;

/**
 * A square canvas as large as its column and the window allow, leaving `chrome` pixels of the window's height for
 * what sits above and below it, and `max` at most (sessions that have the whole window pass a larger one). `deps` remeasure when the layout changes (a new kanji, a pane opening).
 */
export function useBoardSize(chrome: number, deps: DependencyList, max = MAX_CANVAS) {
  const area = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(480);
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    const fit = () => setSize(Math.max(MIN_CANVAS, Math.min(max, element.clientWidth, window.innerHeight - chrome)));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    window.addEventListener('resize', fit);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fit);
    };
    // The caller decides when to remeasure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { area, size };
}
