import type { CustomList } from '@/types/kanji';
import { courseListNames, oldLessonListNames, type CoursePreset, type PresetEntry } from '@/utils/coursePresets';

import { createCustomList, deleteCustomList, getCustomLists, setWordInList } from './queries';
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
 * Creates (or tops up) three lists with every lesson up to `upToLesson`: verbs, adjectives and
 * expressions, in lesson order. Verbs and adjectives are told apart by the dictionary. Safe to run again:
 * existing lists are reused by name and words are added once.
 */
export async function addCourseLists(preset: CoursePreset, upToLesson: number): Promise<CourseListsResult> {
  const lessons = preset.lessons.filter((l) => l.lesson <= upToLesson);
  const found = await findWordsFor(lessons.flatMap((l) => [...l.words, ...l.expressions]));
  const names = courseListNames(preset);
  const result: CourseListsResult = { lists: 0, words: 0, missing: [] };
  const listIds = new Map<string, number>();
  const add = async (name: string, entry: PresetEntry) => {
    const word = found.get(key(entry));
    if (!word) {
      result.missing.push(entry.text);
      return;
    }
    let listId = listIds.get(name);
    if (listId === undefined) {
      listId = await createCustomList(name);
      listIds.set(name, listId);
    }
    if (await setWordInList(listId, word.id, true)) result.words += 1;
  };
  for (const lesson of lessons) {
    for (const entry of lesson.words) {
      const adjective = found.get(key(entry))?.conjugation?.startsWith('adj') ?? false;
      await add(adjective ? names.adjectives : names.verbs, entry);
    }
    for (const entry of lesson.expressions) await add(names.expressions, entry);
  }
  result.lists = listIds.size;
  return result;
}

/** The per-lesson lists earlier versions created for this course that still exist. */
export async function getOldLessonLists(preset: CoursePreset): Promise<CustomList[]> {
  const names = new Set(oldLessonListNames(preset));
  return (await getCustomLists()).filter((list) => names.has(list.name));
}

/** Deletes those lists (only the lists: the words and kanji keep their progress). */
export async function deleteOldLessonLists(preset: CoursePreset): Promise<number> {
  const old = await getOldLessonLists(preset);
  for (const list of old) await deleteCustomList(list.id);
  return old.length;
}
