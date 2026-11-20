import type { Sense, WordKnowledge } from '@/types/kanji';

import type { CoursePreset, PresetEntry } from './coursePresets';
import { extractKanji } from './drills';
import { GRAMMAR_PATTERNS, lessonPatterns, type GrammarPattern } from './grammarPatterns';
import { dayIndex } from './today';
import { wordKind } from './wordImport';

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

/**
 * The page's words in groups (a lesson like 9 has some fifty, too many for one column): the learner's notes words
 * first, "From your notes" (their own, as the notes lines lead the lines), then the rest by kind of word, as an import
 * splits a list (`wordKind`), except that the preset's expressions always go under Expressions.
 */
export type LessonWordGroupKey = 'notes' | 'nouns' | 'verbs' | 'adjectives' | 'adverbs' | 'expressions';

export const LESSON_WORD_GROUPS: readonly { key: LessonWordGroupKey; title: string }[] = [
  { key: 'notes', title: 'From your notes' },
  { key: 'nouns', title: 'Nouns' },
  { key: 'verbs', title: 'Verbs' },
  { key: 'adjectives', title: 'Adjectives' },
  { key: 'adverbs', title: 'Adverbs' },
  { key: 'expressions', title: 'Expressions' },
];

/** What a word needs to be grouped (`LessonWord` in services/db/lesson.ts): its source, how it conjugates, its senses, whether it is known. */
export interface GroupableLessonWord {
  source: 'word' | 'expression' | 'notes' | 'list';
  word: { conjugation: string | null; senses: Sense[] };
  knowledge: WordKnowledge;
}

export interface LessonWordGroup<W> {
  key: LessonWordGroupKey;
  title: string;
  /** In the page's order. */
  words: W[];
  /** Words of the group not known yet (new or learning). */
  toLearn: number;
}

/** The group a lesson word goes in. */
export function lessonWordGroupKey(word: GroupableLessonWord): LessonWordGroupKey {
  if (word.source === 'notes') return 'notes';
  if (word.source === 'expression') return 'expressions';
  return wordKind(word.word);
}

/** The words in their groups, in `LESSON_WORD_GROUPS` order; a group with no word is left out. */
export function lessonWordGroups<W extends GroupableLessonWord>(words: readonly W[]): LessonWordGroup<W>[] {
  return LESSON_WORD_GROUPS.map(({ key, title }) => {
    const inGroup = words.filter((w) => lessonWordGroupKey(w) === key);
    return { key, title, words: inGroup, toLearn: inGroup.filter((w) => w.knowledge !== 'known').length };
  }).filter((g) => g.words.length > 0);
}

/** The count beside a group's title: "12", "12 · 5 to learn", "12 · all known". */
export function lessonGroupCount(total: number, toLearn: number): string {
  if (toLearn === 0) return `${total} · all known`;
  if (toLearn === total) return String(total);
  return `${total} · ${toLearn} to learn`;
}

/**
 * The word group open when the page arrives (the others are collapsed): the notes words when there are any, else the
 * first group with a word still to learn, else none (every word known: the page stays short).
 */
export function initiallyOpenWordGroup(groups: readonly LessonWordGroup<unknown>[]): LessonWordGroupKey | null {
  if (groups.some((g) => g.key === 'notes')) return 'notes';
  return groups.find((g) => g.toLearn > 0)?.key ?? null;
}

/** Lines shown per group of lines before its "Show all N". */
export const LESSON_LINES_SHOWN = 2;

/** From this many patterns on, the grammar section lists the patterns alone, their points behind a disclosure. */
export const LESSON_GRAMMAR_COMPACT_AT = 4;

/** What a line needs to be grouped (`LessonLine` in services/db/lesson.ts). */
export interface GroupableLessonLine {
  /** '' for a notes line. */
  patternId: string;
  source: 'notes' | 'saved' | 'corpus';
  example: { breakdown: { text: string } };
}

export interface LessonLineGroup<L> {
  /** 'notes', or the pattern's id. */
  key: string;
  /** The pattern's id; null for the notes group. */
  patternId: string | null;
  /** The learner's saved lines first, then corpus sentences (the notes group: the notes' order). */
  lines: L[];
}

/**
 * The page's lines in groups: the learner's notes lines first, then one group per pattern in the lesson's order
 * (`patternIds`; a pattern with no line has no group; a pattern not in `patternIds` comes after them), its saved
 * lines before its corpus sentences. A line is shown once: the notes keep it, then the saved lines, then the first group.
 */
export function lessonLineGroups<L extends GroupableLessonLine>(lines: readonly L[], patternIds: readonly string[]): LessonLineGroup<L>[] {
  const rank = (line: L) => (line.source === 'notes' ? 0 : line.source === 'saved' ? 1 : 2);
  const seen = new Set<string>();
  const groups = new Map<string, LessonLineGroup<L>>();
  for (const line of [...lines].sort((a, b) => rank(a) - rank(b))) {
    const text = line.example.breakdown.text;
    if (seen.has(text)) continue;
    seen.add(text);
    const key = line.source === 'notes' ? 'notes' : line.patternId;
    let group = groups.get(key);
    if (!group) {
      group = { key, patternId: key === 'notes' ? null : key, lines: [] };
      groups.set(key, group);
    }
    group.lines.push(line);
  }
  const order = ['notes', ...patternIds];
  const place = (key: string) => (order.includes(key) ? order.indexOf(key) : order.length);
  return [...groups.values()].sort((a, b) => place(a.key) - place(b.key));
}
