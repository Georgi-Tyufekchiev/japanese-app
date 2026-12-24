import { courseListNames, COURSE_PRESETS, oldLessonListNames } from './coursePresets';
import { lessonListName } from './lessonPage';

/** "Core 1–500", as `addCoreLists` names them. */
const CORE_LIST = /^core \d+–\d+$/;

/**
 * Whether a list came from the course (a lesson's words, a course-wide list, a block of core vocabulary, or the list a
 * lesson page is linked to), so the Lists page shows it under Course and the learner's own lists on their own. By name,
 * in any case, as lists are matched everywhere.
 */
export function isCourseList(name: string, linked: readonly string[] = []): boolean {
  const wanted = name.trim().toLowerCase();
  if (CORE_LIST.test(wanted)) return true;
  if (linked.some((other) => other.trim().toLowerCase() === wanted)) return true;
  return COURSE_PRESETS.some((preset) =>
    [
      ...preset.lessons.map((l) => lessonListName(preset, l.lesson)),
      ...Object.values(courseListNames(preset)),
      ...oldLessonListNames(preset),
    ].some((other) => other.toLowerCase() === wanted),
  );
}
