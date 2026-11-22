import type { CustomList } from '@/types/kanji';
import { courseListNames, oldLessonListNames, type CoursePreset, type PresetEntry } from '@/utils/coursePresets';

import { getDatabase } from './connection';
import { addMyWordsIn } from './myWords';
import { addKanjiToList, createCustomList, deleteCustomList, getCustomLists, getKanjiInList, setWordInList } from './queries';
import { runInTransactionAsync } from './transaction';
import { findWordsFor } from './words';

export interface CourseListsResult {
  /** Lists created or topped up. */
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

const key = (entry: PresetEntry) => (entry.reading ? `${entry.text}|${entry.reading}` : entry.text);

/**
 * Creates (or tops up) three lists with every lesson up to `upToLesson`: verbs, adjectives and
 * expressions, in lesson order. Verbs and adjectives are told apart by the dictionary. Safe to run again:
 * existing lists are reused by name and words are added once. The per-lesson lists earlier versions made
 * are removed; kanji the learner added to them move to the course's kanji list first.
 */
export async function addCourseLists(preset: CoursePreset, upToLesson: number): Promise<CourseListsResult> {
  const lessons = preset.lessons.filter((l) => l.lesson <= upToLesson);
  const found = await findWordsFor(lessons.flatMap((l) => [...l.words, ...l.expressions]));
  const names = courseListNames(preset);
  const result: CourseListsResult = { lists: 0, words: 0, missing: [], removedOldLists: 0, movedKanji: 0 };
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

  for (const old of await getOldLessonLists(preset)) {
    if (old.kanjiCount > 0) {
      const kanjiListId = await createCustomList(names.kanji);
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
