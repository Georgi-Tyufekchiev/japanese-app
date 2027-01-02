import { useEffect } from 'react';

import type { ReferencePage } from '@/utils/referencePages';

import { sectionFromHash, type SectionId } from './sections';
import { trail, type Origin } from './trail';

/** Something to open in a section: from Ctrl+K, or from one section to another (a list's word in Words). */
export type NavTarget =
  | { section: 'kanji'; literal: string }
  | { section: 'words'; wordId: number; from?: Origin }
  | { section: 'lists'; listId: number }
  /** `lineKey` and `source`: the saved line the text is, and the Mined source filter it was opened from. */
  | { section: 'breakdown'; text: string; lineKey?: string; source?: string; from?: Origin }
  | { section: 'mined'; lineKey: string; source?: string }
  | { section: 'grammar'; patternId: string; from?: Origin }
  /** A reference page's tab (Making questions, Connectors…), from a question word or starter in a line. */
  | { section: 'grammar'; page: ReferencePage['key']; from?: Origin }
  /** Tama's journey: back on the road, or with a pane open (Today's Tama link opens the postcard when Tama is back). */
  | { section: 'journey'; place?: 'road'; panel?: 'book' | 'gifts' | 'postcard' };

/** Shows `target`'s section and hands the target to it; Back returns to what was on screen (trail.ts). */
export function navigate(target: NavTarget): void {
  trail.go(target);
}

/** The section showing, and how a rail click changes it. */
export function useSection(): [SectionId, (id: SectionId) => void] {
  const section = trail.store((s) => s.section);
  return [section ?? sectionFromHash(window.location.hash), trail.goSection];
}

/** Runs `open` with each target meant for `section`, as the section shows or while it is showing. */
export function useNavTarget<S extends SectionId>(section: S, open: (target: Extract<NavTarget, { section: S }>) => void): void {
  const target = trail.store((s) => s.target);
  useEffect(() => {
    if (target?.section !== section) return;
    trail.store.setState({ target: null });
    open(target as Extract<NavTarget, { section: S }>);
    // `open` is a fresh closure each render; only a new target matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, section]);
}
