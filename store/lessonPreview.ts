import { create } from 'zustand';

interface LessonPreview {
  /** The lesson browsed to on the Lessons tab, or null while it shows the learner's own (`shownLesson`). */
  preview: number | null;
  setPreview: (lesson: number | null) => void;
}

/**
 * The Lessons tab's preview, kept while the app is open: switching tabs and back keeps the lesson browsed to, while
 * Today's "Your lesson" clears it first, so that link always opens the lesson it names. `/lessons/[n]` has its own.
 */
export const useLessonPreview = create<LessonPreview>()((set) => ({
  preview: null,
  setPreview: (preview) => set({ preview }),
}));
