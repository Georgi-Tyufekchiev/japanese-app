import type { Word, WordRow } from '@/types/kanji';
import type { LessonNote } from '@/utils/lessonNotes';

import { getDatabase } from './connection';
import { toWord } from './queries';

/**
 * The learner's own lesson notes (utils/lessonNotes.ts, docs/lesson-and-speaking.md 2.3), merged in from a file and
 * kept in user.db `lesson_notes`. The lesson page, its word review and Add course lists (`addCourseLists`, which puts
 * the page's words in the lesson's list) read them; on their own they are never the learner's words (no knowledge,
 * no Saved lines).
 */

interface LessonNoteRow {
  preset: string;
  lesson: number;
  key: string;
  kind: LessonNote['kind'];
  position: number;
  word_id: number | null;
  text: string;
  example: string | null;
  updated_at: string;
}

/** Every note, for a backup or a sync, in a stable order. */
export async function getAllLessonNotes(): Promise<LessonNote[]> {
  const rows = await getDatabase().getAllAsync<LessonNoteRow>(
    `SELECT preset, lesson, key, kind, position, word_id, text, example, updated_at FROM lesson_notes
      ORDER BY preset, lesson, kind DESC, position, key`,
  );
  return rows.map((r) => ({
    preset: r.preset,
    lesson: r.lesson,
    key: r.key,
    kind: r.kind,
    position: r.position,
    wordId: r.word_id,
    text: r.text,
    example: r.example,
    updatedAt: r.updated_at,
  }));
}

/** A notes word as the lesson page shows it: the dictionary's word, and the notes' example line for it. */
export interface LessonNoteWord {
  word: Word;
  /** The word table's example (bracket syntax), or null. */
  example: string | null;
}

export interface LessonNotesOfLesson {
  /** In the notes' order; a word this dictionary doesn't hold is left out. */
  words: LessonNoteWord[];
  /** The grammar example lines (bracket syntax), in the notes' order. */
  lines: { key: string; text: string }[];
}

/** One lesson's notes, words and lines, in one statement. */
export async function getLessonNotes(preset: string, lesson: number): Promise<LessonNotesOfLesson> {
  type Row = Partial<WordRow> & { note_kind: string; note_key: string; note_text: string; note_example: string | null };
  const rows = await getDatabase().getAllAsync<Row>(
    `SELECT n.kind AS note_kind, n.key AS note_key, n.text AS note_text, n.example AS note_example, w.*
       FROM lesson_notes n
       LEFT JOIN words w ON w.id = n.word_id
      WHERE n.preset = ? AND n.lesson = ?
      ORDER BY n.position, n.key`,
    preset,
    lesson,
  );
  const words: LessonNoteWord[] = [];
  const lines: LessonNotesOfLesson['lines'] = [];
  for (const row of rows) {
    if (row.note_kind === 'line') lines.push({ key: row.note_key, text: row.note_text });
    // A word this dictionary doesn't hold (the LEFT JOIN found nothing) is left out.
    else if (typeof row.id === 'number') words.push({ word: toWord(row as WordRow), example: row.note_example });
  }
  return { words, lines };
}

/** Only the lines of a lesson (the lesson page loads its lines after the rest). */
export async function getLessonNoteLines(preset: string, lesson: number): Promise<LessonNotesOfLesson['lines']> {
  return getDatabase().getAllAsync<{ key: string; text: string }>(
    `SELECT key, text FROM lesson_notes WHERE preset = ? AND lesson = ? AND kind = 'line' ORDER BY position, key`,
    preset,
    lesson,
  );
}

/** The lines of lessons 1..`upTo`, by lesson in the notes' order, in one statement (the grammar drill's first sentences). */
export async function getLessonNoteLinesUpTo(preset: string, upTo: number): Promise<{ key: string; lesson: number; text: string }[]> {
  return getDatabase().getAllAsync<{ key: string; lesson: number; text: string }>(
    `SELECT key, lesson, text FROM lesson_notes WHERE preset = ? AND lesson <= ? AND kind = 'line' ORDER BY lesson, position, key`,
    preset,
    upTo,
  );
}
