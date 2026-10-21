import { create } from 'zustand';

interface CanvasPreferences {
  /** Pencil Mode palm guard (see KanjiCanvas). Kept across kanji and sessions until the app restarts. */
  pencilMode: boolean;
  showGrid: boolean;
  /** Stroke direction / order feedback after Reveal; loaded from the writing settings at startup. */
  strokeFeedback: boolean;
  togglePencilMode: () => void;
  toggleGrid: () => void;
  setStrokeFeedback: (on: boolean) => void;
}

export const useCanvasStore = create<CanvasPreferences>()((set) => ({
  pencilMode: false,
  showGrid: true,
  strokeFeedback: true,
  togglePencilMode: () => set((state) => ({ pencilMode: !state.pencilMode })),
  toggleGrid: () => set((state) => ({ showGrid: !state.showGrid })),
  setStrokeFeedback: (strokeFeedback) => set({ strokeFeedback }),
}));
