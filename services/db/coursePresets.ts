import { lessonListNames, type CoursePreset, type PresetEntry } from '@/utils/coursePresets';

import { createCustomList, setWordInList } from './queries';
import { findWordsFor } from './words';

export interface CourseListsResult {
  /** Lists created or topped up. */
  lists: number;
  /** Words newly in those lists (ones already there are not counted). */
  words: number;
  /** Entries the dictionary does not have. */
  missing: string[];
}

const key = (entry: PresetEntry) => (entry.reading ? `${entry.text}|${entry.reading}` : entry.text);

/**
 * Creates (or tops up) one list per lesson up to `upToLesson`: its verbs and adjectives, and its
 * expressions. Safe to run again: existing lists are reused by name and words are added once.
 */
export async function addCourseLists(preset: CoursePreset, upToLesson: number): Promise<CourseListsResult> {
  const lessons = preset.lessons.filter((l) => l.lesson <= upToLesson);
  const found = await findWordsFor(lessons.flatMap((l) => [...l.words, ...l.expressions]));
  const result: CourseListsResult = { lists: 0, words: 0, missing: [] };
  for (const lesson of lessons) {
    const names = lessonListNames(preset, lesson.lesson);
    for (const [name, entries] of [
      [names.words, lesson.words],
      [names.expressions, lesson.expressions],
    ] as const) {
      if (entries.length === 0) continue;
      const listId = await createCustomList(name);
      result.lists += 1;
      for (const entry of entries) {
        const word = found.get(key(entry));
        if (!word) {
          result.missing.push(entry.text);
          continue;
        }
        if (await setWordInList(listId, word.id, true)) result.words += 1;
      }
    }
  }
  return result;
}

