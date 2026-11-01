import { useEffect } from 'react';
import { create } from 'zustand';

import { itemById, type ShopItem } from '../../shop/catalogue';
import type { PreviewPose } from '../../shop/wearing';

/**
 * What is built so far (docs/pc-shop.md 11, H2 steps): the items whose render hooks exist. The stall only sells what
 * can already be shown, so nobody spends coins on a lantern that has nowhere to stand. Garden items, the veranda's
 * baskets and toys and the extras join as their steps land; coins accrue either way.
 */
export const BUILT_KINDS: ReadonlySet<ShopItem['kind']> = new Set(['theme', 'cursor', 'paper']);

/** Built: Study's looks, and what Tama and Yuki wear. Baskets and toys (kind 'wear' with no wear slot) wait for the veranda's slots. */
export const isBuilt = (item: ShopItem): boolean => BUILT_KINDS.has(item.kind) || (item.kind === 'wear' && !!item.wear);

/** The shop's pane in the garden's side pane (the badge, Ctrl+K and `S` open it from anywhere). */
export const useShopPane = create<{ open: boolean; set: (open: boolean) => void }>((set) => ({
  open: false,
  set: (open) => set({ open }),
}));

/** Opens the shop where it lives: the garden's side pane. */
export function openShop(): void {
  useShopPane.getState().set(true);
  window.location.hash = '/garden';
}

/**
 * Something being tried before buying: nothing is spent, and Esc ends it (docs/pc-shop.md 3). For Tama's and Yuki's
 * wear, `pose` is the pose strip's choice (null: as they are now; a hat is shown on the road).
 */
export const usePreview = create<{
  trying: ShopItem | null;
  pose: PreviewPose | null;
  start: (item: ShopItem) => void;
  setPose: (pose: PreviewPose | null) => void;
  end: () => void;
}>((set) => ({
  trying: null,
  pose: null,
  start: (trying) => set({ trying, pose: null }),
  setPose: (pose) => set({ pose }),
  end: () => set({ trying: null, pose: null }),
}));

/** Whether Tama is in the garden (not away on the road), set by the scroll: a wear preview needs somebody to wear it. */
export const useTamaHere = create<{ here: boolean }>(() => ({ here: true }));

/**
 * How many review sessions are open. The coin badge holds still while one is (it never animates mid-review) and ticks
 * up once when the last one closes. Call `useInSession()` from a component that is a session.
 */
export const useSessions = create<{ open: number }>(() => ({ open: 0 }));

export function useInSession(): void {
  useEffect(() => {
    useSessions.setState((s) => ({ open: s.open + 1 }));
    // A session ends any preview (docs/pc-shop.md 3): the look is the learner's own while they work.
    usePreview.getState().end();
    return () => useSessions.setState((s) => ({ open: s.open - 1 }));
  }, []);
}

/** The "X is yours · Undo" toast: ten seconds, then the purchase is kept for good. */
export const UNDO_MS = 10_000;

export const useToast = create<{ itemId: string | null; show: (itemId: string) => void; hide: () => void }>((set) => ({
  itemId: null,
  show: (itemId) => set({ itemId }),
  hide: () => set({ itemId: null }),
}));

/** Whether an item id is one this build knows (a newer catalogue's file may hold others). */
export const known = (id: string): boolean => itemById(id) !== undefined;
