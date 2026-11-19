import { fnv1a } from './savedLines';

/**
 * The learner's own lesson notes (docs/lesson-and-speaking.md 2.3): the words and example lines of a course lesson,
 * merged in once from a file (a partial backup holding only `lessonNotes`). They are lesson content, not the learner's
 * words: they show only on their own lesson's page and in its "Review these words", never in lists, My words, Saved
 * lines, word knowledge, drills or flashcards.
 */

export type LessonNoteKind = 'word' | 'line';

export interface LessonNote {
  /** The course preset's id (`CoursePreset.id`, e.g. 'mnn1'). */
  preset: string;
  lesson: number;
  /** Stable on every device (`lessonNoteKey`), never a row id. */
  key: string;
  kind: LessonNoteKind;
  /** Order among the lesson's words, or among its lines. */
  position: number;
  /** Words: the JMdict word id; lines: null. */
  wordId: number | null;
  /** Words: as written in the notes; lines: the Japanese in bracket syntax (学生[がくせい]). */
  text: string;
  /** Words: the word table's example line (bracket syntax), shown under the word on the lesson page; lines: null. */
  example: string | null;
  updatedAt: string;
}

export const isLessonNoteKind = (value: unknown): value is LessonNoteKind => value === 'word' || value === 'line';

/** A note's key within its lesson: its kind and a hash of its text, so the same note is one row on every device. */
export function lessonNoteKey(kind: LessonNoteKind, text: string): string {
  return `${kind === 'word' ? 'w' : 'l'}:${fnv1a(text.normalize('NFC'))}`;
}
