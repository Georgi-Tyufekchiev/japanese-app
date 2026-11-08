import { create } from 'zustand';

/** Where the popup sits on the page, in viewport pixels (its host is `position: fixed`): below the word, or above it. */
export interface Place {
  left: number;
  top?: number;
  bottom?: number;
}

export const usePlace = create<{ place: Place | null }>(() => ({ place: null }));

const WIDTH = 540;
const HEIGHT = 330;
const GAP = 8;

/** The popup's place for a word at `rect`: below it when there is room (or more than above), else above; inside the window. */
export function placeFor(rect: { left: number; right: number; top: number; bottom: number }, view: { width: number; height: number }): Place {
  const left = Math.max(8, Math.min(rect.left, view.width - WIDTH - 8));
  const below = view.height - rect.bottom - GAP;
  const above = rect.top - GAP;
  if (below >= HEIGHT || below >= above) return { left, top: rect.bottom + GAP };
  return { left, bottom: view.height - rect.top + GAP };
}
