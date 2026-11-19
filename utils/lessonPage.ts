import type { CoursePreset, PresetEntry } from './coursePresets';
import { extractKanji } from './drills';
import { GRAMMAR_PATTERNS, lessonPatterns, type GrammarPattern } from './grammarPatterns';
import { dayIndex } from './today';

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
  /**
   * Distinct kanji of the preset's words and expressions (and of `extraTexts`), in order of appearance. Not what the
   * page shows: it lists only those of them the learner has started (`getLessonPage`).
   */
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
  /** Words (preset, notes and linked list, each once). */
  wordsTotal: number;
  wordsKnown: number;
  /** Kanji in the lesson's words that the dictionary lists, started or not (not in the line: the page says it has none to show). */
  kanjiTotal: number;
  /** Those the learner has started (the page lists these and no others). */
  kanjiStarted: number;
  patterns: number;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The line at the top: "9 of 14 words known · 3 kanji started · 4 patterns". A part with nothing in it
 * is left out (no "0 kanji started"); a lesson with nothing at all says so.
 */
export function lessonSummary(counts: LessonCounts): string {
  const parts: string[] = [];
  if (counts.wordsTotal > 0) parts.push(`${counts.wordsKnown} of ${plural(counts.wordsTotal, 'word')} known`);
  if (counts.kanjiStarted > 0) parts.push(`${counts.kanjiStarted} kanji started`);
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

/** How many times a pattern of the learner's own lesson is in the day's draw, against once for an earlier lesson's. */
export const REMINDER_OWN_LESSON_WEIGHT = 3;

/**
 * Today's grammar reminder (docs/navigation-redesign.md 3.2): one pattern of lessons 1 to `lesson`, chosen by the date
 * alone (`dayIndex`, the way the kanji of the day is, so a widget could show the same one), the patterns of the
 * learner's own lesson `REMINDER_OWN_LESSON_WEIGHT` times as likely as an earlier lesson's. Reminders, never lessons:
 * only patterns with refresher points. `date` is the learner's local date, YYYY-MM-DD. Null without a lesson, or when
 * no pattern of those lessons has points.
 */
export function reminderOfTheDay(lesson: number | null, date: string): GrammarPattern | null {
  if (lesson === null) return null;
  const pool: GrammarPattern[] = [];
  for (const pattern of GRAMMAR_PATTERNS) {
    if (pattern.mnn === null || pattern.mnn > lesson || pattern.points.length === 0) continue;
    const weight = pattern.mnn === lesson ? REMINDER_OWN_LESSON_WEIGHT : 1;
    for (let i = 0; i < weight; i += 1) pool.push(pattern);
  }
  return pool.length === 0 ? null : pool[dayIndex(date, pool.length)];
}
