import type { CustomList } from '@/types/kanji';
import { courseListNames, oldLessonListNames, type CoursePreset } from '@/utils/coursePresets';

import { getDatabase } from './connection';
import { getLessonWordsForList } from './lesson';
import { addMyWordsIn } from './myWords';
import {
  addKanjiToList,
  addWordsToList,
  createCustomList,
  deleteCustomList,
  getCustomLists,
  getKanjiInList,
} from './queries';
import { runInTransactionAsync } from './transaction';

export interface CourseListsResult {
  /** Lists created or topped up (one per lesson for a course). */
  lists: number;
  /** Words newly in those lists (ones already there are not counted). */
  words: number;
  /** Entries the dictionary does not have. */
  missing: string[];
  /** Per-lesson lists from earlier versions that were removed. */
  removedOldLists: number;
  /** Kanji from those lists, moved to the course's kanji list. */
  movedKanji: number;
}

/**
 * Fills each lesson's list, lessons 1 to `upToLesson`, with every word its lesson page shows: the preset's words and
 * expressions, the learner's notes' words, and what the list already holds, in the page's order. The list is the one
 * the lesson page links ("MNN 4 · words" unless the learner linked another), so the page and its list agree. Like every
 * word put in a list, the words join My words. Safe to run again: lists are reused by name, words added once, and a
 * lesson with no words gets no list. The course-wide lists earlier versions made ("MNN · verbs", "· adjectives", "· expressions") are left to the
 * learner, except the oldest per-lesson ones, which are removed with their kanji moved to the course's kanji list.
 */
export async function addCourseLists(preset: CoursePreset, upToLesson: number): Promise<CourseListsResult> {
  const result: CourseListsResult = { lists: 0, words: 0, missing: [], removedOldLists: 0, movedKanji: 0 };
  for (let lesson = 1; lesson <= upToLesson; lesson += 1) {
    const { wordIds, listName, missing } = await getLessonWordsForList(lesson, preset);
    result.missing.push(...missing);
    if (wordIds.length === 0) continue;
    const listId = await createCustomList(listName);
    result.lists += 1;
    result.words += await addWordsToList(listId, wordIds);
  }

  for (const old of await getOldLessonLists(preset)) {
    if (old.kanjiCount > 0) {
      const kanjiListId = await createCustomList(courseListNames(preset).kanji);
      const kanji = await getKanjiInList(old.id);
      result.movedKanji += await addKanjiToList(kanjiListId, kanji.map((k) => k.id));
    }
    await deleteCustomList(old.id);
    result.removedOldLists += 1;
  }
  return result;
}

/** The per-lesson lists earlier versions created for this course that still exist. */
async function getOldLessonLists(preset: CoursePreset): Promise<CustomList[]> {
  const names = new Set(oldLessonListNames(preset));
  return (await getCustomLists()).filter((list) => names.has(list.name));
}

/** Words per core list: "Core 1–500", "Core 501–1000", ... */
export const CORE_CHUNK = 500;

/**
 * The core vocabulary (the most used words in everyday sentences, see scripts/etl/core.js) as lists of
 * CORE_CHUNK words, most common first, up to `size` words. Safe to run again.
 */
export async function addCoreLists(size: number): Promise<CourseListsResult> {
  const db = getDatabase();
  const rows = await db.getAllAsync<{ id: number; core_rank: number }>(
    'SELECT id, core_rank FROM words WHERE core_rank <= ? ORDER BY core_rank',
    size,
  );
  const result: CourseListsResult = { lists: 0, words: 0, missing: [], removedOldLists: 0, movedKanji: 0 };
  for (let start = 1; start <= size; start += CORE_CHUNK) {
    const end = Math.min(start + CORE_CHUNK - 1, size);
    const chunk = rows.filter((r) => r.core_rank >= start && r.core_rank <= end);
    if (chunk.length === 0) continue;
    const listId = await createCustomList(`Core ${start}–${end}`);
    result.lists += 1;
    await runInTransactionAsync(db, async (txn) => {
      // One timestamp for the chunk: insertion order (rowid) keeps the frequency order.
      const now = new Date().toISOString();
      const added: number[] = [];
      for (const row of chunk) {
        const { changes } = await txn.runAsync(
          'INSERT OR IGNORE INTO word_list_items (list_id, word_id, added_at) VALUES (?, ?, ?)',
          listId,
          row.id,
          now,
        );
        result.words += changes;
        if (changes > 0) added.push(row.id);
      }
      // As every word put in a list, they join My words.
      await addMyWordsIn(txn, added, new Date(now));
    });
  }
  return result;
}
