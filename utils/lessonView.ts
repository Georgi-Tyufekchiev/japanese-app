/**
 * The pure decisions of the Lessons tab (docs/phone-ui-overhaul.md 3): which lesson is on screen, and what the Grammar
 * part's one button does there. Browsing only ever changes the preview; the learner's lesson is written by
 * "Set as my lesson" alone.
 */

/** The lesson on screen: the one browsed to, else the learner's, else lesson 1. */
export const shownLesson = (preview: number | null, mine: number | null): number => preview ?? mine ?? 1;

/** The preview after choosing `lesson`: none when it is the learner's own, so the page follows their lesson again. */
export const previewAfter = (lesson: number, mine: number | null): number | null => (lesson === mine ? null : lesson);

interface GrammarActionInput {
  lesson: number;
  /** A lesson with no grammar patterns has nothing to practise. */
  hasPatterns: boolean;
  /** The lessons the workbook has exercises for. */
  workbookLessons: ReadonlySet<number>;
  /** Whether the sentence drill has something for the lesson; null while that is being read. */
  drillReady: boolean | null;
}

/**
 * The label of the lesson's practice button, or null for none. A lesson with its own exercises or a sentence drill is
 * practised; one past the workbook with neither says honestly that it reviews the earlier lessons. Null too while the
 * sentence drill is still unknown, so the label never changes under the thumb.
 */
export function grammarActionLabel({ lesson, hasPatterns, workbookLessons, drillReady }: GrammarActionInput): string | null {
  if (!hasPatterns) return null;
  if (workbookLessons.has(lesson)) return 'Practise grammar';
  if (drillReady === null) return null;
  if (drillReady) return 'Practise grammar';
  const earlier = [...workbookLessons].filter((n) => n <= lesson);
  if (earlier.length === 0) return null;
  const last = Math.max(...earlier);
  return last === 1 ? 'Review lesson 1' : `Review lessons 1–${last}`;
}
