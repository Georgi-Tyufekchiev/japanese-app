import { create } from 'zustand';

interface CanvasPreferences {
  /** Pencil Mode palm guard (see KanjiCanvas). Kept across kanji and sessions until the app restarts. */
  pencilMode: boolean;
  showGrid: boolean;
  togglePencilMode: () => void;
  toggleGrid: () => void;
}

export const useCanvasStore = create<CanvasPreferences>()((set) => ({
  pencilMode: false,
  showGrid: true,
  togglePencilMode: () => set((state) => ({ pencilMode: !state.pencilMode })),
  toggleGrid: () => set((state) => ({ showGrid: !state.showGrid })),
}));
