import { create } from 'zustand';

import { NO_FILTERS, type KanjiFilters } from '@/types/kanji';

interface BrowserState {
  /** Search text and filters survive navigating to a kanji and back. */
  search: string;
  filters: KanjiFilters;
  /**
   * Incremented when writing progress changes elsewhere (e.g. the detail screen's box selector),
   * so the grid refetches its Leitner badges.
   */
  progressRevision: number;
  setSearch: (search: string) => void;
  setFilter: <K extends keyof KanjiFilters>(key: K, value: KanjiFilters[K]) => void;
  resetFilters: () => void;
  notifyProgressChanged: () => void;
}

export const useBrowserStore = create<BrowserState>()((set) => ({
  search: '',
  filters: NO_FILTERS,
  progressRevision: 0,
  setSearch: (search) => set({ search }),
  setFilter: (key, value) => set((state) => ({ filters: { ...state.filters, [key]: value } })),
  resetFilters: () => set({ filters: NO_FILTERS }),
  notifyProgressChanged: () => set((state) => ({ progressRevision: state.progressRevision + 1 })),
}));
