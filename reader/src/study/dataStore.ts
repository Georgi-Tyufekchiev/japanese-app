import { create } from 'zustand';

/** Bumped when the learner's data changed outside a view (a merged backup), so open views load again. */
export const useDataStore = create<{ revision: number; changed: () => void }>((set) => ({
  revision: 0,
  changed: () => set((state) => ({ revision: state.revision + 1 })),
}));
