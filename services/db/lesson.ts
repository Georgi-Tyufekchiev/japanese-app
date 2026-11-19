import { leitnerName, type KanjiSummary, type LeitnerStatus, type Word, type WordKnowledge } from '@/types/kanji';
import { COURSE_PRESETS, type CoursePreset, type PresetEntry } from '@/utils/coursePresets';
import { fullForm } from '@/utils/grammarNotes';
import type { GrammarPattern } from '@/utils/grammarPatterns';
import { lessonContent, lessonSummary, type LessonCounts } from '@/utils/lessonPage';

import { getGrammarSettings, getPatternExamples, getPatternInSavedLines, type PatternExample } from './grammar';
import { getCustomLists, getKanjiSummaries, getWordsInList } from './queries';
import { findWordsFor } from './words';
import { getWordKnowledge } from './wordStates';

/** Saved lines and corpus sentences shown per pattern. */
export const LESSON_SAVED_LINES_PER_PATTERN = 2;
export const LESSON_CORPUS_LINES_PER_PATTERN = 2;

/** Where a word on the lesson page comes from. */
export type LessonWordSource = 'word' | 'expression' | 'list';

export interface LessonWord {
  word: Word;
  /** What to show as the headword: the form to learn (a な-adjective with its な). */
  form: string;
  knowledge: WordKnowledge;
  source: LessonWordSource;
}

export interface LessonKanji {
  kanji: KanjiSummary;
  /** Writing status: null = New (no row in writing_progress). */
  status: LeitnerStatus;
  /** "New", "Starting" ... "Mastered": never "Box N". */
  statusName: string;
}

export interface LessonLine {
  /** The lesson's pattern this line uses (`GrammarPattern.id`). */
  patternId: string;
  /** The learner's own saved line, or a corpus sentence. */
  source: 'saved' | 'corpus';
  example: PatternExample;
}

export interface LessonList {
  id: number;
  name: string;
  wordCount: number;
}

export interface LessonPage {
  lesson: number;
  /** "9 of 14 words known · 3 of 5 kanji started · 4 patterns". */
  summary: string;
  counts: LessonCounts;
  /** The lesson's patterns, each with its refresher `points`. */
  patterns: GrammarPattern[];
  /** Preset words, then expressions, then the linked list's other words. */
  words: LessonWord[];
  /** Preset entries the dictionary doesn't have (none, when the presets test passes). */
  missing: string[];
  kanji: LessonKanji[];
  /** Per pattern: the learner's saved lines first, then corpus sentences. */
  lines: LessonLine[];
  /** The list the learner keeps the lesson's words in: its name as stored, and the list itself when it exists. */
  linkedListName: string | null;
  list: LessonList | null;
}

const entryKey = (entry: PresetEntry) => (entry.reading ? `${entry.text}|${entry.reading}` : entry.text);

/**
 * Everything the lesson page shows for lesson `lesson` of `preset` (default: Minna no Nihongo):
 * its words and how well they are known, its kanji with their writing status, its grammar with refreshers,
 * and the lines that use that grammar.
 */
export async function getLessonPage(lesson: number, preset: CoursePreset = COURSE_PRESETS[0]): Promise<LessonPage> {
  const { linkedListName, list, listWords, content } = await loadLessonContent(lesson, preset);

  const found = await findWordsFor([...content.words, ...content.expressions]);
  const missing: string[] = [];
  const entries: { word: Word; source: LessonWordSource }[] = [];
  const seen = new Set<number>();
  const add = (word: Word, source: LessonWordSource) => {
    if (seen.has(word.id)) return;
    seen.add(word.id);
    entries.push({ word, source });
  };
  for (const [entry, source] of [
    ...content.words.map((e) => [e, 'word'] as const),
    ...content.expressions.map((e) => [e, 'expression'] as const),
  ]) {
    const word = found.get(entryKey(entry));
    if (word) add(word, source);
    else missing.push(entry.text);
  }
  for (const word of listWords) add(word, 'list');

  const knowledge = await getWordKnowledge(entries.map((e) => e.word.id));
  const words: LessonWord[] = entries.map(({ word, source }) => ({
    word,
    form: fullForm(word),
    knowledge: knowledge.get(word.id) ?? 'new',
    source,
  }));

  // Kanji the dictionary doesn't list (outside Joyo and Jinmeiyo) have no page and are left out.
  const kanji: LessonKanji[] = (content.kanji.length > 0 ? await getKanjiSummaries(content.kanji) : []).map((k) => ({
    kanji: k,
    status: k.leitnerBox,
    statusName: leitnerName(k.leitnerBox),
  }));

  const lines: LessonLine[] = [];
  for (const pattern of content.patterns) {
    const saved = await getPatternInSavedLines(pattern, LESSON_SAVED_LINES_PER_PATTERN);
    const corpus = await getPatternExamples(pattern, LESSON_CORPUS_LINES_PER_PATTERN);
    lines.push(
      ...saved.map((example) => ({ patternId: pattern.id, source: 'saved' as const, example })),
      ...corpus.map((example) => ({ patternId: pattern.id, source: 'corpus' as const, example })),
    );
  }

  const counts: LessonCounts = {
    wordsTotal: words.length,
    wordsKnown: words.filter((w) => w.knowledge === 'known').length,
    kanjiTotal: kanji.length,
    kanjiStarted: kanji.filter((k) => k.status !== null).length,
    patterns: content.patterns.length,
  };

  return {
    lesson,
    summary: lessonSummary(counts),
    counts,
    patterns: content.patterns,
    words,
    missing,
    kanji,
    lines,
    linkedListName,
    list,
  };
}

async function loadLessonContent(lesson: number, preset: CoursePreset) {
  const settings = await getGrammarSettings();
  const linkedListName = settings.lessonLists[lesson] ?? null;
  const list = linkedListName ? await findList(linkedListName) : null;
  const listWords = list ? await getWordsInList(list.id) : [];
  const content = lessonContent(
    preset,
    lesson,
    listWords.map((w) => w.word),
  );
  return { linkedListName, list, listWords, content };
}

/**
 * The kanji of a lesson (its preset words and expressions and its linked list's words), as the characters. What the
 * "Practise writing" source `lesson:N` draws from; kanji the dictionary doesn't hold match nothing.
 */
export async function getLessonKanjiLiterals(lesson: number, preset: CoursePreset = COURSE_PRESETS[0]): Promise<string[]> {
  return (await loadLessonContent(lesson, preset)).content.kanji.map((k) => k.normalize('NFC'));
}

/** The list with that name (lists are matched by name, like in a sync), ignoring case. */
async function findList(name: string): Promise<LessonList | null> {
  const wanted = name.trim().toLowerCase();
  const list = (await getCustomLists()).find((l) => l.name.trim().toLowerCase() === wanted);
  return list ? { id: list.id, name: list.name, wordCount: list.wordCount } : null;
}
