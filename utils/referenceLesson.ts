import { getPattern } from '@/utils/grammarPatterns';

/**
 * The lesson of a reference page's item (utils/referencePages.ts), phone and reader: the Minna no Nihongo lesson of the
 * pattern it links to, and whether that lesson is after the learner's (shown dimmed, never hidden). An item with no
 * pattern, a pattern the book doesn't teach, or no lesson set is never later.
 */
export interface ItemLesson {
  lesson: number | null;
  later: boolean;
}

/** The lesson that teaches a pattern, or null (no pattern, unknown id, not in the book). */
export const patternLesson = (patternId: string | null | undefined): number | null =>
  patternId ? (getPattern(patternId)?.mnn ?? null) : null;

/** Whether a lesson is after the learner's; never with no lesson on either side. */
export const isLaterLesson = (lesson: number | null, myLesson: number | null): boolean =>
  lesson !== null && myLesson !== null && lesson > myLesson;

export const itemLesson = (patternId: string | null | undefined, myLesson: number | null): ItemLesson => {
  const lesson = patternLesson(patternId);
  return { lesson, later: isLaterLesson(lesson, myLesson) };
};
