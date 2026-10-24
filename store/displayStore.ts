import { create } from 'zustand';

interface DisplayPreferences {
  /** Show verbs in the polite ます form in reviews and flashcards (`politeVerbs` in the ui settings). */
  politeVerbs: boolean;
  setPoliteVerbs: (on: boolean) => void;
}

/** How words are shown; loaded from the ui settings at startup, changed in Review settings. */
export const useDisplayStore = create<DisplayPreferences>()((set) => ({
  politeVerbs: true,
  setPoliteVerbs: (politeVerbs) => set({ politeVerbs }),
}));
