import { create } from 'zustand';

import { NO_WORD_FILTERS, type WordFilters } from '@/types/words';

interface WordBrowserState {
  /** Search text and filters of the Words tab survive opening a word and coming back. */
  search: string;
  filters: WordFilters;
  setSearch: (search: string) => void;
  setFilter: <K extends keyof WordFilters>(key: K, value: WordFilters[K]) => void;
  resetFilters: () => void;
}

export const useWordBrowserStore = create<WordBrowserState>()((set) => ({
  search: '',
  filters: NO_WORD_FILTERS,
  setSearch: (search) => set({ search }),
  setFilter: (key, value) => set((state) => ({ filters: { ...state.filters, [key]: value } })),
  resetFilters: () => set({ filters: NO_WORD_FILTERS }),
}));
