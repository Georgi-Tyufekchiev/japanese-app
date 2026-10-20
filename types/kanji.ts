/** JLPT level where 5 = N5 (easiest) and 1 = N1 (hardest). */
export type JlptLevel = 1 | 2 | 3 | 4 | 5;

/** Leitner writing box: 1 = new / failed, 5 = mastered. */
export type LeitnerBox = 1 | 2 | 3 | 4 | 5;

export type ReadingType = 'on' | 'kun';
export type ReviewMode = 'writing' | 'flashcard';

export const JLPT_LEVELS: readonly JlptLevel[] = [5, 4, 3, 2, 1];
export const LEITNER_BOXES: readonly LeitnerBox[] = [1, 2, 3, 4, 5];

export function isLeitnerBox(value: unknown): value is LeitnerBox {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5;
}

export function isJlptLevel(value: unknown): value is JlptLevel {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5;
}

/** Kanji ids are Unicode code points, so they never change between dictionary builds. */
export function kanjiIdFromLiteral(literal: string): number {
  return literal.normalize('NFC').codePointAt(0) ?? 0;
}

export function literalFromKanjiId(id: number): string {
  return String.fromCodePoint(id);
}

// ---------------------------------------------------------------------------
// Raw database rows (column names as stored; JSON columns still serialized)
// ---------------------------------------------------------------------------

export interface KanjiRow {
  id: number;
  literal: string;
  stroke_count: number;
  grade: number | null;
  jlpt: number | null;
  onyomi: string;
  kunyomi: string;
  meanings: string;
  stroke_paths: string;
  stroke_types: string;
  stroke_starts: string;
  radical: string;
  lookalike_ids: string;
  frequency: number | null;
  /** From the user database (writing_progress), 1 when the kanji has no progress yet. */
  leitner_box: number;
}

export type KanjiSummaryRow = Pick<
  KanjiRow,
  'id' | 'literal' | 'stroke_count' | 'jlpt' | 'onyomi' | 'kunyomi' | 'meanings' | 'leitner_box'
>;

export interface WordRow {
  id: number;
  word: string;
  reading: string;
  furigana: string;
  senses: string;
  jlpt: number | null;
  rank: number;
}

export interface KanjiWordRow extends WordRow {
  kanji_reading: string | null;
  reading_type: ReadingType | null;
}

export interface SentenceRow {
  id: number;
  japanese: string;
  english: string;
  surface: string;
}

// ---------------------------------------------------------------------------
// Domain models used by the UI
// ---------------------------------------------------------------------------

/** Lightweight record for lists and search results (no stroke data). */
export interface KanjiSummary {
  id: number;
  literal: string;
  strokeCount: number;
  jlpt: JlptLevel | null;
  onyomi: string[];
  kunyomi: string[];
  meanings: string[];
  leitnerBox: LeitnerBox;
}

export interface Kanji extends KanjiSummary {
  grade: number | null;
  /** SVG path `d` strings in stroke order, drawn in a 109x109 viewBox. */
  strokePaths: string[];
  /** KanjiVG stroke type per stroke (e.g. '㇑', '㇕a'); '' when unknown. */
  strokeTypes: string[];
  /** Start point of each stroke in the 109x109 viewBox, for stroke-number labels. */
  strokeStarts: ([number, number] | null)[];
  radical: string;
  lookalikeIds: number[];
  frequency: number | null;
}

/** One ruby segment: kanji runs carry their reading, kana runs have none. */
export interface FuriganaSegment {
  text: string;
  reading?: string;
}

export interface Sense {
  /** JMdict part-of-speech codes, e.g. 'n', 'v5r', 'adj-i'. */
  pos: string[];
  glosses: string[];
  /** JMdict misc codes, e.g. 'uk' (usually kana), 'col' (colloquial). */
  misc: string[];
}

export interface Word {
  id: number;
  word: string;
  reading: string;
  furigana: FuriganaSegment[];
  senses: Sense[];
  /** First sense's glosses, for compact display. */
  meaning: string;
  /** Estimated from the hardest kanji in the word; JMdict carries no JLPT data. */
  jlpt: JlptLevel | null;
  /** JMdict frequency bucket, lower = more common. */
  rank: number;
}

/** A word as an example of one specific kanji, with the reading that kanji takes in it. */
export interface KanjiWord extends Word {
  /** As listed in the kanji's onyomi/kunyomi; null for jukujikun such as 今日. */
  kanjiReading: string | null;
  readingType: ReadingType | null;
}

export interface ExampleSentence {
  id: number;
  japanese: string;
  english: string;
  /** How the word appears in the sentence (the cloze target). */
  surface: string;
}

export interface KanjiDetails extends Kanji {
  words: KanjiWord[];
  lookalikes: KanjiSummary[];
}

export interface WordDetails extends Word {
  kanji: KanjiSummary[];
  sentences: ExampleSentence[];
}

export interface DashboardStats {
  totalKanji: number;
  joyoCount: number;
  jinmeiyoCount: number;
  /** Count per JLPT level; `null` level holds kanji outside the JLPT lists. */
  byJlpt: { level: JlptLevel | null; count: number }[];
  byLeitnerBox: { box: LeitnerBox; count: number }[];
  srsDueCount: number;
}
