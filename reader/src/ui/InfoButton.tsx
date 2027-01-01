import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { create } from 'zustand';

/** Which InfoButton is open: one at a time, so opening a second closes the first. */
export const useOpenInfo = create<{ open: string | null }>(() => ({ open: null }));

/** Toggles one button's popover; `open: false` only closes it when it is the one that is open. */
export function setInfoOpen(id: string, open: boolean) {
  useOpenInfo.setState((s) => (open ? { open: id } : s.open === id ? { open: null } : s));
}

/**
 * The "?" for how something works (docs/ui-standard-pc.md 7, "Behind a ?"): a small round quiet button that opens a
 * popover below it. Esc (focus returns to the button), a click outside and a second click close it. Works in a shadow
 * root too: the outside click is listened for on the button's root node, and on the document for what lies beyond it.
 */
export function InfoButton({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const open = useOpenInfo((s) => s.open === id);
  const wrapper = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLSpanElement>(null);

  // Rightwards from the button where there is room (the pages hang it leftwards otherwise: ui/controls.css).
  useLayoutEffect(() => {
    if (!open || !wrapper.current || !popover.current) return;
    const fits = wrapper.current.getBoundingClientRect().left + popover.current.offsetWidth < document.documentElement.clientWidth;
    popover.current.toggleAttribute('data-rightwards', fits);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const root = button.current?.getRootNode();
    const close = () => setInfoOpen(id, false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Taken here, so the page under the popover doesn't also act on it (as KeysPanel does).
      event.stopImmediatePropagation();
      event.preventDefault();
      close();
      button.current?.focus();
    };
    const onPointer = (event: Event) => {
      const path = event.composedPath();
      if (wrapper.current && path.includes(wrapper.current)) return;
      // A click inside a closed shadow root reaches the document as its host: the root's own listener decides.
      if (root instanceof ShadowRoot && event.currentTarget !== root && path.includes(root.host)) return;
      close();
    };
    window.addEventListener('keydown', onKey, true);
    const targets = new Set<EventTarget>([root ?? document, document]);
    for (const target of targets) target.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      for (const target of targets) target.removeEventListener('pointerdown', onPointer, true);
    };
  }, [open, id]);

  // A button that goes away while open must not leave the store pointing at it.
  useEffect(() => () => setInfoOpen(id, false), [id]);

  return (
    <span ref={wrapper} className="info">
      <button
        ref={button}
        type="button"
        className="button small quiet info-button"
        aria-label={`About ${label}`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setInfoOpen(id, !open)}
      >
        ?
      </button>
      <span ref={popover} id={id} className={open ? 'info-popover open' : 'info-popover'}>
        {children}
      </span>
    </span>
  );
}
