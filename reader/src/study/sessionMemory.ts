import { useEffect, useLayoutEffect, useRef } from 'react';

import { trail, type Arrival } from './trail';

/**
 * The DOM side of the way back (trail.ts): follows what is scrolled and focused on the page, and puts both back once
 * the content is there. Memory only, nothing is stored.
 */

/** What scrolls on its own in Study: the main pane, the grammar index, the panes beside a table or a sentence. */
const SCROLLERS = ['.main', '.grammar-list', '.word-pane', '.piece-pane'];
/** Content that has not come by now is not coming. */
const GIVE_UP_MS = 5000;
const FOCUSABLE = 'button, a[href], input, textarea, select, summary, [tabindex]';

/** A name for a focused element that still finds it once the page is built again. */
function baseKey(element: Element): string {
  const named = element.getAttribute('data-focus') || element.id;
  return named || `${element.tagName}:${element.getAttribute('data-piece') ?? element.getAttribute('aria-label') ?? element.textContent}`;
}

const candidates = (root: ParentNode) => [...root.querySelectorAll(FOCUSABLE)];

export function focusKey(root: ParentNode, element: Element): string | null {
  const key = baseKey(element);
  const at = candidates(root)
    .filter((other) => baseKey(other) === key)
    .indexOf(element);
  return at < 0 ? null : `${at}|${key}`;
}

export function findFocus(root: ParentNode, saved: string): Element | null {
  const bar = saved.indexOf('|');
  const key = saved.slice(bar + 1);
  return candidates(root).filter((other) => baseKey(other) === key)[Number(saved.slice(0, bar))] ?? null;
}

/**
 * Puts an arrival's scroll and focus back as the content comes in. Stops at the learner's first click, wheel or key,
 * and never takes focus from something focused since. `pending` names the scrollers not yet in place.
 */
function settle(arrival: Arrival, pending: Set<string>): () => void {
  const main = document.querySelector('.main')!;
  const held = document.activeElement;
  let focus = arrival.focus;
  for (const scroller of [...Object.keys(arrival.scroll), '.main']) pending.add(scroller);

  const apply = () => {
    for (const scroller of pending) {
      const element = document.querySelector(scroller);
      if (!element) continue;
      const top = arrival.scroll[scroller] ?? 0;
      element.scrollTop = top;
      if (Math.abs(element.scrollTop - top) < 1) pending.delete(scroller);
    }
    if (focus === null) return;
    const active = document.activeElement;
    if (active && active !== document.body && active !== held) {
      focus = null;
      return;
    }
    const found = findFocus(main, focus) as HTMLElement | null;
    if (!found) return;
    focus = null;
    found.focus({ preventScroll: true });
  };

  const observer = new MutationObserver(apply);
  const events = ['wheel', 'pointerdown', 'keydown', 'touchstart'] as const;
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
    pending.clear();
    for (const name of events) window.removeEventListener(name, stop, true);
  };
  const timer = setTimeout(stop, GIVE_UP_MS);
  for (const name of events) window.addEventListener(name, stop, true);
  observer.observe(main, { childList: true, subtree: true });
  apply();
  return stop;
}

/** The app's one hook into the trail: the browser's history, and the page's scroll and focus. */
export function useTrailPage(): void {
  const arrival = trail.store((s) => s.arrival);
  const pending = useRef(new Set<string>());

  useEffect(() => {
    const onScroll = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const scroller = SCROLLERS.find((selector) => target.matches(selector));
      if (scroller && !pending.current.has(scroller)) trail.keepScroll(scroller, target.scrollTop);
    };
    const onFocus = (event: FocusEvent) => {
      const main = document.querySelector('.main');
      // The rail and the palette are not the page: what was focused on it stays the answer.
      if (main && event.target instanceof Element && main.contains(event.target)) trail.keepFocus(focusKey(main, event.target));
    };
    trail.arrive();
    window.addEventListener('popstate', trail.arrive);
    window.addEventListener('hashchange', trail.arrive);
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    document.addEventListener('focusin', onFocus);
    return () => {
      window.removeEventListener('popstate', trail.arrive);
      window.removeEventListener('hashchange', trail.arrive);
      document.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('focusin', onFocus);
    };
  }, []);

  // Before the browser paints, so the clamped scroll of the page that left is not taken for this one's.
  useLayoutEffect(() => (arrival ? settle(arrival, pending.current) : undefined), [arrival]);
}
