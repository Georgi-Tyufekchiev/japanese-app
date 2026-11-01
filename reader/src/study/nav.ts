import { useEffect } from 'react';
import { create } from 'zustand';

import type { SectionId } from './sections';

/** Something to open in a section: from Ctrl+K, or from one section to another (a list's word in Words). */
export type NavTarget =
  | { section: 'kanji'; literal: string }
  | { section: 'words'; wordId: number }
  | { section: 'lists'; listId: number }
  | { section: 'breakdown'; text: string }
  | { section: 'grammar'; patternId: string }
  /** The garden, with the camera on one of its zones (Today's Tama link goes to the gate when Tama is back). */
  | { section: 'garden'; place?: 'veranda' | 'pond' | 'hill' | 'gate' | 'road'; panel?: 'book' | 'gifts' };

const useNavStore = create<{ target: NavTarget | null; set: (target: NavTarget | null) => void }>((set) => ({
  target: null,
  set: (target) => set({ target }),
}));

/** Shows `target`'s section and hands the target to it. */
export function navigate(target: NavTarget): void {
  useNavStore.getState().set(target);
  window.location.hash = `/${target.section}`;
}

/** Runs `open` with each target meant for `section`, as the section shows or while it is showing. */
export function useNavTarget<S extends SectionId>(section: S, open: (target: Extract<NavTarget, { section: S }>) => void): void {
  const target = useNavStore((s) => s.target);
  useEffect(() => {
    if (target?.section !== section) return;
    useNavStore.getState().set(null);
    open(target as Extract<NavTarget, { section: S }>);
    // `open` is a fresh closure each render; only a new target matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, section]);
}
