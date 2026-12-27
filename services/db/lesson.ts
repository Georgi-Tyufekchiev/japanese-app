import { leitnerName, type KanjiSummary, type LeitnerStatus, type Word, type WordKnowledge } from '@/types/kanji';
import { COURSE_PRESETS, type CoursePreset, type PresetEntry } from '@/utils/coursePresets';
import { fullForm } from '@/utils/grammarNotes';
import type { GrammarPattern } from '@/utils/grammarPatterns';
import { lessonContent, lessonListName, lessonSummary, type LessonContent, type LessonCounts } from '@/utils/lessonPage';

import { breakDownTexts } from './breakdown';
import { getDatabase } from './connection';
import { getGrammarSettings, getPatternLines, type PatternExample } from './grammar';
import { getLessonNoteLines, getLessonNotes, type LessonNotesOfLesson } from './lessonNotes';
import { myWordIdsAmong } from './myWords';
import { getCustomLists, getKanjiSummaries, getWordsInList } from './queries';
import { findWordsFor } from './words';
import { getWordKnowledge } from './wordStates';

/** Saved lines and corpus sentences shown per pattern. */
export const LESSON_SAVED_LINES_PER_PATTERN = 2;
export const LESSON_CORPUS_LINES_PER_PATTERN = 2;

/** Where a word on the lesson page comes from: the preset's words or expressions, the learner's notes, the linked list. */
export type LessonWordSource = 'word' | 'expression' | 'notes' | 'list';

export interface LessonWord {
  word: Word;
  /** What to show as the headword: the form to learn (a な-adjective with its な). */
  form: string;
  knowledge: WordKnowledge;
  source: LessonWordSource;
  /** The example line of the word in the learner's notes (bracket syntax), whatever the source; null without one. */
  example: string | null;
}

export interface LessonKanji {
  kanji: KanjiSummary;
  /** Writing status: always a box here, the page lists only kanji the learner has started. */
  status: LeitnerStatus;
  /** "New", "Starting" ... "Mastered": never "Box N". */
  statusName: string;
}

export interface LessonLine {
  /** The lesson's pattern this line uses (`GrammarPattern.id`); '' for a notes line. */
  patternId: string;
  /** A grammar example from the learner's lesson notes, one of their saved lines for a pattern, or a corpus sentence. */
  source: 'notes' | 'saved' | 'corpus';
  example: PatternExample;
}

export interface LessonList {
  id: number;
  name: string;
  wordCount: number;
}

export interface LessonPage {
  lesson: number;
  /** "9 of 14 words known · 3 kanji started · 4 patterns". */
  summary: string;
  counts: LessonCounts;
  /** The words are only the course's starter words, part of the lesson's vocabulary (`hasStartersOnly`). */
  startersOnly: boolean;
  /** The lesson's patterns, each with its refresher `points`. */
  patterns: GrammarPattern[];
  /** Preset words, then expressions, then the notes' other words, then the linked list's other words. */
  words: LessonWord[];
  /** Preset entries the dictionary doesn't have (none, when the presets test passes). */
  missing: string[];
  /** Words "Add course lists" would still bring into My words: in neither My words nor the lesson's list. */
  wordsToAdd: number;
  /** The kanji of the words that the learner has started (a `writing_progress` row), in order of appearance. */
  kanji: LessonKanji[];
  /** The notes' lines, then per pattern the learner's saved lines and corpus sentences. Empty when asked without `lines`. */
  lines: LessonLine[];
  /** The list the learner keeps the lesson's words in: its name as stored, and the list itself when it exists. */
  linkedListName: string | null;
  list: LessonList | null;
}

const entryKey = (entry: PresetEntry) => (entry.reading ? `${entry.text}|${entry.reading}` : entry.text);

/**
 * Everything the lesson page shows for lesson `lesson` of `preset` (default: Minna no Nihongo):
 * its words and how well they are known, the kanji of those words that the learner has started with their writing
 * status, its grammar with refreshers, and the lines that use that grammar. The lines are the slow part (a corpus
 * search and a breakdown per pattern): `{ lines: false }` leaves them out, and `getLessonLines` brings them later.
 */
export async function getLessonPage(
  lesson: number,
  preset: CoursePreset = COURSE_PRESETS[0],
  options: { lines?: boolean } = {},
): Promise<LessonPage> {
  const { linkedListName, list, listWords, notes, content } = await loadLessonContent(lesson, preset, getWordsInList);

  const found = await findWordsFor([...content.words, ...content.expressions]);
  const { entries, missing } = lessonEntries(content, found, notes.words.map((n) => n.word), listWords);

  // A notes word's example goes with it, also when the preset or the list brought the word.
  const examples = new Map<number, string>();
  for (const { word, example } of notes.words) if (example && !examples.has(word.id)) examples.set(word.id, example);
  const knowledge = await getWordKnowledge(entries.map((e) => e.word.id));
  // A list's word never joins My words again (the learner may have taken it out), so it isn't one to add.
  const listed = new Set(listWords.map((w) => w.id));
  const notListed = entries.map((e) => e.word.id).filter((id) => !listed.has(id));
  const wordsToAdd = notListed.length - (await myWordIdsAmong(notListed)).size;
  const words: LessonWord[] = entries.map(({ word, source }) => ({
    word,
    form: fullForm(word),
    knowledge: knowledge.get(word.id) ?? 'new',
    source,
    example: examples.get(word.id) ?? null,
  }));

  // Kanji the dictionary doesn't list (outside Joyo and Jinmeiyo) have no page and are left out; of the rest only those
  // the learner has started are shown (Minna no Nihongo doesn't teach the kanji of its words), so the section grows as they learn.
  const inWords = content.kanji.length > 0 ? await getKanjiSummaries(content.kanji) : [];
  const kanji: LessonKanji[] = inWords
    .filter((k) => k.leitnerBox !== null)
    .map((k) => ({ kanji: k, status: k.leitnerBox, statusName: leitnerName(k.leitnerBox) }));

  const lines = options.lines === false ? [] : await linesWithNotes(content.patterns, notes.lines);

  const counts: LessonCounts = {
    wordsTotal: words.length,
    wordsKnown: words.filter((w) => w.knowledge === 'known').length,
    kanjiTotal: inWords.length,
    kanjiStarted: kanji.length,
    patterns: content.patterns.length,
  };

  return {
    lesson,
    summary: lessonSummary(counts),
    counts,
    startersOnly: hasStartersOnly(entries, notes.words.length),
    patterns: content.patterns,
    words,
    missing,
    wordsToAdd,
    kanji,
    lines,
    linkedListName,
    list,
  };
}

/** What Today and the Lessons hub show of a lesson: the counts of its page, without the page. */
export interface LessonSummary {
  lesson: number;
  /** The line of the page: "9 of 14 words known · 3 kanji started · 4 patterns". */
  summary: string;
  counts: LessonCounts;
  /** As `LessonPage.startersOnly`. */
  startersOnly: boolean;
  /** The lesson's patterns, each with its refresher `points`. */
  patterns: GrammarPattern[];
  /** Words of the lesson the learner doesn't know yet (new, or learning), for "left to do". */
  wordsToLearn: number;
}

/**
 * The same counts and summary line as `getLessonPage(lesson).summary`, in a few statements and without building the
 * page: only ids and spellings of the words are read, the kanji are counted in one statement. Today and the Lessons
 * hub use it.
 */
export async function getLessonSummary(lesson: number, preset: CoursePreset = COURSE_PRESETS[0]): Promise<LessonSummary> {
  const { listWords, notes, content } = await loadLessonContent(lesson, preset, listWordIds);
  const found = await findWordsFor([...content.words, ...content.expressions]);
  const { entries } = lessonEntries(content, found, notes.words.map((n) => n.word), listWords);
  const [knowledge, kanji] = await Promise.all([
    getWordKnowledge(entries.map((e) => e.word.id)),
    content.kanji.length > 0
      ? getDatabase().getFirstAsync<{ total: number; started: number }>(
          `SELECT COUNT(*) AS total, COUNT(wp.box) AS started
             FROM json_each(?) AS j
             JOIN kanji k ON k.literal = j.value
             LEFT JOIN writing_progress wp ON wp.kanji_id = k.id`,
          JSON.stringify(content.kanji.map((l) => l.normalize('NFC'))),
        )
      : null,
  ]);
  const wordsKnown = entries.filter((e) => knowledge.get(e.word.id) === 'known').length;
  const counts: LessonCounts = {
    wordsTotal: entries.length,
    wordsKnown,
    kanjiTotal: kanji?.total ?? 0,
    kanjiStarted: kanji?.started ?? 0,
    patterns: content.patterns.length,
  };
  return {
    lesson,
    summary: lessonSummary(counts),
    counts,
    startersOnly: hasStartersOnly(entries, notes.words.length),
    patterns: content.patterns,
    wordsToLearn: counts.wordsTotal - wordsKnown,
  };
}

/** A lesson's words for its list: the page's words in the page's order, and the name of the list the page links. */
export interface LessonWordsForList {
  wordIds: number[];
  /** The linked list's name as stored (`lessonLists`), else the list named `lessonListName`, which the page then links. */
  listName: string;
  /** Preset entries the dictionary doesn't have. */
  missing: string[];
}

/**
 * The words the lesson page shows (the preset's, the notes', the linked list's; each once), for "Add course lists",
 * the one place the notes' words go into a list (and so into My words).
 */
export async function getLessonWordsForList(lesson: number, preset: CoursePreset = COURSE_PRESETS[0]): Promise<LessonWordsForList> {
  const { linkedListName, listWords, notes, content } = await loadLessonContent(lesson, preset, listWordIds);
  const found = await findWordsFor([...content.words, ...content.expressions]);
  const { entries, missing } = lessonEntries(content, found, notes.words.map((n) => n.word), listWords);
  return { wordIds: entries.map((e) => e.word.id), listName: linkedListName ?? lessonListName(preset, lesson), missing };
}

/** The lessons of a course with words on their page: the preset's and those with notes words, in order. */
export async function getCourseLessons(preset: CoursePreset = COURSE_PRESETS[0]): Promise<number[]> {
  const rows = await getDatabase().getAllAsync<{ lesson: number }>(
    `SELECT DISTINCT lesson FROM lesson_notes WHERE preset = ? AND kind = 'word' AND word_id IS NOT NULL`,
    preset.id,
  );
  const lessons = new Set(rows.map((r) => r.lesson));
  for (const l of preset.lessons) if (l.words.length + l.expressions.length > 0) lessons.add(l.lesson);
  return [...lessons].sort((a, b) => a - b);
}

/** The ids and spellings of a list's words, in the list's order (no knowledge, no senses). */
async function listWordIds(listId: number): Promise<ListWord[]> {
  return getDatabase().getAllAsync<ListWord>(
    `SELECT w.id, w.word
       FROM word_list_items i
       JOIN words w ON w.id = i.word_id
      WHERE i.list_id = ?
      ORDER BY i.added_at, i.rowid`,
    listId,
  );
}

/**
 * The lines of a lesson: the grammar examples of the learner's notes first (when `lesson` is given), then per pattern
 * the learner's saved lines, then corpus sentences; no line twice.
 */
export async function getLessonLines(
  patterns: readonly GrammarPattern[],
  lesson?: number,
  preset: CoursePreset = COURSE_PRESETS[0],
): Promise<LessonLine[]> {
  return linesWithNotes(patterns, lesson === undefined ? [] : await getLessonNoteLines(preset.id, lesson));
}

async function linesWithNotes(patterns: readonly GrammarPattern[], noteLines: LessonNotesOfLesson['lines']): Promise<LessonLine[]> {
  const notes = await notesLines(noteLines);
  const perPattern = await getPatternLines(patterns, LESSON_SAVED_LINES_PER_PATTERN, LESSON_CORPUS_LINES_PER_PATTERN);
  const seen = new Set(notes.map((n) => n.example.breakdown.text));
  const lines: LessonLine[] = [...notes];
  patterns.forEach((pattern, i) => {
    for (const [source, examples] of [
      ['saved', perPattern[i].saved],
      ['corpus', perPattern[i].corpus],
    ] as const) {
      for (const example of examples) {
        if (seen.has(example.breakdown.text)) continue;
        seen.add(example.breakdown.text);
        lines.push({ patternId: pattern.id, source, example });
      }
    }
  });
  return lines;
}

/** The notes' lines of a lesson, in the notes' order, broken down (their bracket readings become hints); no English. */
async function notesLines(rows: LessonNotesOfLesson['lines']): Promise<LessonLine[]> {
  if (rows.length === 0) return [];
  const breakdowns = await breakDownTexts(rows.map((r) => r.text));
  return breakdowns.map((breakdown) => ({
    patternId: '',
    source: 'notes' as const,
    example: { breakdown, highlight: [], english: null },
  }));
}

/** The lesson's content, its notes and its linked list's words (`loadListWords` brings them whole or only their ids and spellings). */
async function loadLessonContent<L extends ListWord>(
  lesson: number,
  preset: CoursePreset,
  loadListWords: (listId: number) => Promise<L[]>,
) {
  const [settings, notes] = await Promise.all([getGrammarSettings(), getLessonNotes(preset.id, lesson)]);
  // Without a link in the settings (a backup merge carries lists but never the `grammar` setting), the list named as a photo would name it.
  const stored = settings.lessonLists[lesson] ?? null;
  const list = await findList(stored ?? lessonListName(preset, lesson));
  const linkedListName = stored ?? list?.name ?? null;
  const listWords = list ? await loadListWords(list.id) : [];
  const content = lessonContent(preset, lesson, [...notes.words.map((w) => w.word.word), ...listWords.map((w) => w.word)]);
  return { linkedListName, list, listWords, notes, content };
}

type ListWord = Pick<Word, 'id' | 'word'>;

/**
 * Every word is from the preset: the notes add none and the linked list none of its own. A list that "Add course lists"
 * filled holds the preset's words only, so it doesn't count.
 */
function hasStartersOnly(entries: readonly { source: LessonWordSource }[], notesWords: number): boolean {
  return entries.length > 0 && notesWords === 0 && entries.every((e) => e.source === 'word' || e.source === 'expression');
}

/**
 * The words of a lesson, each once, in the page's order: the preset's words, then its expressions, the notes' other
 * words, the linked list's other words; and the preset entries the dictionary doesn't have.
 */
function lessonEntries<W extends ListWord>(
  content: LessonContent,
  found: ReadonlyMap<string, W>,
  notesWords: readonly W[],
  listWords: readonly W[],
): { entries: { word: W; source: LessonWordSource }[]; missing: string[] } {
  const missing: string[] = [];
  const entries: { word: W; source: LessonWordSource }[] = [];
  const seen = new Set<number>();
  const add = (word: W, source: LessonWordSource) => {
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
  for (const word of notesWords) add(word, 'notes');
  for (const word of listWords) add(word, 'list');
  return { entries, missing };
}

/**
 * The kanji of a lesson's words (its preset words and expressions, its notes words and its linked list's), as the characters, started
 * or not. "Practise writing" (`lesson:N`, `sourceClause` in writing.ts) keeps those the learner has started, like the page;
 * kanji the dictionary doesn't hold match nothing.
 */
export async function getLessonKanjiLiterals(lesson: number, preset: CoursePreset = COURSE_PRESETS[0]): Promise<string[]> {
  return (await loadLessonContent(lesson, preset, listWordIds)).content.kanji.map((k) => k.normalize('NFC'));
}

/** The list with that name (lists are matched by name, like in a sync), ignoring case. */
async function findList(name: string): Promise<LessonList | null> {
  const wanted = name.trim().toLowerCase();
  const list = (await getCustomLists()).find((l) => l.name.trim().toLowerCase() === wanted);
  return list ? { id: list.id, name: list.name, wordCount: list.wordCount } : null;
}
