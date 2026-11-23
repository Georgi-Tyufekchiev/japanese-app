import { create } from 'zustand';

interface DataRevisionState {
  /**
   * Bumped when the learner's data may have changed under an open screen: a sync, a merged backup file or a restore
   * was applied, or the app came back to the front (the day may have turned). Today and Review load again from it.
   */
  revision: number;
  bump: () => void;
}

export const useDataRevision = create<DataRevisionState>()((set) => ({
  revision: 0,
  bump: () => set((state) => ({ revision: state.revision + 1 })),
}));

/** Tells the open screens that the data (or the day) may have changed. */
export function notifyDataChanged(): void {
  useDataRevision.getState().bump();
}
