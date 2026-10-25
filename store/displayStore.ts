import { create } from 'zustand';

interface DisplayPreferences {
  /** Show verbs in the polite ます form in reviews and flashcards (`politeVerbs` in the ui settings). */
  politeVerbs: boolean;
  setPoliteVerbs: (on: boolean) => void;
  /** Furigana over the words in a list's Meanings review (`listFurigana` in the ui settings). */
  listFurigana: boolean;
  setListFurigana: (on: boolean) => void;
  /** Readings shown on flashcard fronts from the start, not only after ふりがな (`cardFrontReading`). */
  cardFrontReading: boolean;
  setCardFrontReading: (on: boolean) => void;
}

/** How words are shown; loaded from the ui settings at startup, changed in Review settings. */
export const useDisplayStore = create<DisplayPreferences>()((set) => ({
  politeVerbs: true,
  setPoliteVerbs: (politeVerbs) => set({ politeVerbs }),
  listFurigana: true,
  setListFurigana: (listFurigana) => set({ listFurigana }),
  cardFrontReading: false,
  setCardFrontReading: (cardFrontReading) => set({ cardFrontReading }),
}));
