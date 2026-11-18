import { useEffect } from 'react';
import { browser } from 'wxt/browser';
import { create } from 'zustand';

/**
 * How wide the transcript and the lyrics panels are, as a share of the window (docs/pc-redesign.md P9): one width for
 * every site and the local player, 30% at first, dragged between 20% and 50%. Kept for this PC and carried in the PC
 * file as a preference (`pcStorage.ts`, `pcFile.ts`).
 */
export const PANEL_WIDTH_KEY = 'onigi-reader:panel-width';
export const PANEL_SHARE_MIN = 0.2;
export const PANEL_SHARE_MAX = 0.5;
export const PANEL_SHARE_DEFAULT = 0.3;
/** One arrow key on the drag handle. */
export const PANEL_SHARE_STEP = 0.02;

/** A share kept or dragged to, brought into 20% to 50% (anything that is not a number is the first width). */
export function clampShare(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return PANEL_SHARE_DEFAULT;
  return Math.round(Math.min(PANEL_SHARE_MAX, Math.max(PANEL_SHARE_MIN, value)) * 1000) / 1000;
}

/**
 * The share a drag to `x` gives for a panel whose right edge is at `right`, in a window `width` wide. `slack` is what
 * the panel's box takes beyond its own width (the padding of a side column, a drawer's margin), measured when the drag
 * starts, so the handle stays under the pointer.
 */
export function shareFromPointer(x: number, right: number, width: number, slack = 0): number {
  return width > 0 ? clampShare((right - x + slack) / width) : PANEL_SHARE_DEFAULT;
}

interface WidthState {
  share: number;
}

export const usePanelShare = create<WidthState>(() => ({ share: PANEL_SHARE_DEFAULT }));

/** Reads the kept width (a page that has none keeps 30%). */
export async function loadPanelShare(): Promise<void> {
  try {
    const stored = (await browser.storage.local.get(PANEL_WIDTH_KEY))[PANEL_WIDTH_KEY];
    if (typeof stored === 'number') usePanelShare.setState({ share: clampShare(stored) });
  } catch {
    // Storage unavailable: the first width.
  }
}

/** Sets the width; `keep` writes it down (at the end of a drag, or a key press), not at every pixel of one. */
export function setPanelShare(share: number, keep: boolean): void {
  const next = clampShare(share);
  usePanelShare.setState({ share: next });
  if (keep) void browser.storage.local.set({ [PANEL_WIDTH_KEY]: next }).catch(() => undefined);
}

/** The width as CSS, for places outside a shadow root. */
export const shareWidth = (share: number): string => `${Math.round(share * 1000) / 10}vw`;

/**
 * Hands the width to the shadow root a panel sits in, as `--onigi-panel-share` on its host, so the site's own CSS
 * (a drawer, a column) can use it, and keeps it up to date while it is dragged. Also loads the kept width once.
 */
export function usePanelWidthVar(element: { current: Element | null }, active: boolean): number {
  const share = usePanelShare((s) => s.share);
  useEffect(() => {
    void loadPanelShare();
  }, []);
  useEffect(() => {
    const root = element.current?.getRootNode();
    const host = root instanceof ShadowRoot ? (root.host as HTMLElement) : null;
    if (host) host.style.setProperty('--onigi-panel-share', String(share));
  }, [element, share, active]);
  return share;
}
