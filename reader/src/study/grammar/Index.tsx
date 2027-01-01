import { useLayoutEffect, useRef, type ReactNode } from 'react';

import { setScroll, useGrammar } from './session';

/** Stretches the sticky index from where it is now to the foot of the window, as the page scrolls under the title. */
function useFitWindow(ref: React.RefObject<HTMLElement | null>, fixed: boolean) {
  // A layout effect, so the list has its height before the chosen row is placed in it.
  useLayoutEffect(() => {
    const element = ref.current;
    const pane = element?.closest('.main');
    if (!element || !pane || fixed) return;
    const fit = () => {
      element.style.setProperty('--index-top', `${Math.max(element.getBoundingClientRect().top, 0)}px`);
    };
    fit();
    pane.addEventListener('scroll', fit, { passive: true });
    window.addEventListener('resize', fit);
    return () => {
      pane.removeEventListener('scroll', fit);
      window.removeEventListener('resize', fit);
    };
  }, [ref, fixed]);
}

/**
 * The list beside what is chosen in it: its own scroll, kept under `name` for the session, with the chosen row brought
 * into view. `embedded` is an index inside a longer page (Counters & numbers), which flows with it.
 */
export function GrammarIndex({ name, head, embedded = false, children }: { name: string; head?: ReactNode; embedded?: boolean; children: ReactNode }) {
  const aside = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useFitWindow(aside, embedded);

  useLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    box.scrollTop = useGrammar.getState().scroll[name] ?? 0;
    const row = box.querySelector<HTMLElement>('.active');
    if (!row) return;
    const above = row.getBoundingClientRect().top - box.getBoundingClientRect().top;
    // Moves the list alone: scrollIntoView would move the page too.
    if (above < 0 || above + row.offsetHeight > box.clientHeight) box.scrollTop += above - box.clientHeight / 3;
  }, [name]);

  return (
    <aside ref={aside} className={`grammar-index${embedded ? ' embedded' : ''}`}>
      {head}
      <div ref={list} className="grammar-list" onScroll={(e) => setScroll(name, e.currentTarget.scrollTop)}>
        {children}
      </div>
    </aside>
  );
}
