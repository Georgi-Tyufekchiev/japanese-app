import type { CoursePreset, PresetEntry } from './coursePresets';
import { extractKanji } from './drills';
import { lessonPatterns, type GrammarPattern } from './grammarPatterns';

/**
 * The lesson page (docs/lesson-and-speaking.md 2): what a Minna no Nihongo lesson holds and how ready the learner
 * is for it. This file is the pure part: what the lesson contains and the line at the top.
 */

/** What a lesson contains, before anything is looked up in the dictionary or the learner's data. */
export interface LessonContent {
  lesson: number;
  /** Verbs and adjectives the preset lists for the lesson (dictionary forms). */
  words: PresetEntry[];
  /** Greetings and set phrases the preset lists for the lesson. */
  expressions: PresetEntry[];
  /** The grammar patterns the lesson teaches, in list order (each with its refresher `points`). */
  patterns: GrammarPattern[];
  /** Distinct kanji of the preset's words and expressions (and of `extraTexts`), in order of appearance. */
  kanji: string[];
}

/**
 * The lesson's own content. A lesson the preset doesn't hold (yet) has no words, but may still have patterns.
 * `extraTexts`: more spellings whose kanji belong to the lesson, such as the words of its linked list.
 */
export function lessonContent(preset: CoursePreset, lesson: number, extraTexts: readonly string[] = []): LessonContent {
  const held = preset.lessons.find((l) => l.lesson === lesson);
  const words = held?.words ?? [];
  const expressions = held?.expressions ?? [];
  return {
    lesson,
    words,
    expressions,
    patterns: lessonPatterns(lesson),
    kanji: extractKanji([...words, ...expressions].map((e) => e.text).concat(extraTexts).join('')),
  };
}

/** The counts the line at the top of the page is made of. */
export interface LessonCounts {
  /** Words (preset and linked list, each once). */
  wordsTotal: number;
  wordsKnown: number;
  kanjiTotal: number;
  /** Kanji with a writing status (not "New"). */
  kanjiStarted: number;
  patterns: number;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The line at the top: "9 of 14 words known · 3 of 5 kanji started · 4 patterns". A part with nothing in it
 * is left out; a lesson with nothing at all says so.
 */
export function lessonSummary(counts: LessonCounts): string {
  const parts: string[] = [];
  if (counts.wordsTotal > 0) parts.push(`${counts.wordsKnown} of ${plural(counts.wordsTotal, 'word')} known`);
  if (counts.kanjiTotal > 0) parts.push(`${counts.kanjiStarted} of ${counts.kanjiTotal} kanji started`);
  if (counts.patterns > 0) parts.push(plural(counts.patterns, 'pattern'));
  return parts.length > 0 ? parts.join(' · ') : 'Nothing in this lesson yet';
}

/** The name a lesson's word list gets when the learner adds its word table from a photo: "MNN 12 · words". */
export function lessonListName(preset: CoursePreset, lesson: number): string {
  return `${preset.short} ${lesson} · words`;
}

/** `lessonLists` as stored (a JSON object, so lesson numbers arrive as strings): lessons 1-50 with a list name. */
export function parseLessonLists(value: unknown): Record<number, string> {
  const lists: Record<number, string> = {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return lists;
  for (const [key, name] of Object.entries(value)) {
    const lesson = Number(key);
    if (Number.isInteger(lesson) && lesson >= 1 && lesson <= 50 && typeof name === 'string' && name.trim() !== '') {
      lists[lesson] = name.trim();
    }
  }
  return lists;
}
