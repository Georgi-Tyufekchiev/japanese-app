/** JLPT level where 5 = N5 (easiest) and 1 = N1 (hardest). */
export type JlptLevel = 1 | 2 | 3 | 4 | 5;

/** Leitner writing box: 1 = new / failed, 5 = mastered. */
export type LeitnerBox = 1 | 2 | 3 | 4 | 5;

export type ReadingType = 'on' | 'kun';
/** 'produce': a word's English -> Japanese flashcard, with a memory of its own. */
export type ReviewMode = 'writing' | 'flashcard' | 'produce';

export const JLPT_LEVELS: readonly JlptLevel[] = [5, 4, 3, 2, 1];
export const LEITNER_BOXES: readonly LeitnerBox[] = [1, 2, 3, 4, 5];
/** KANJIDIC2 grades: 1-6 elementary school, 8 secondary school (Joyo), 9 Jinmeiyo. */
export const KANJI_GRADES = [1, 2, 3, 4, 5, 6, 8, 9] as const;
export type KanjiGrade = (typeof KANJI_GRADES)[number];

/** Writing progress: a Leitner box, or null for a kanji that has never been practised ("New"). */
export type LeitnerStatus = LeitnerBox | null;

/** Reading-type marks: (C) Chinese-derived on'yomi, (J) native Japanese kun'yomi. */
export const READING_TYPE_LABELS = { on: '音 (C)', kun: '訓 (J)', special: '特' } as const;

/**
 * The fixed intervals of the Leitner boxes before writing reviews moved to FSRS; only used to carry old
 * due dates over (`leitnerDueDate`).
 */
export const LEITNER_INTERVAL_DAYS: Record<LeitnerBox, number> = { 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 };

const LEITNER_NAMES: Record<LeitnerBox, string> = {
  1: 'Starting',
  2: 'Familiar',
  3: 'Confident',
  4: 'Strong',
  5: 'Mastered',
};

/**
 * How long a kanji in each box is likely remembered: the box follows the FSRS stability of its writing
 * (thresholds in `services/srs/writingSchedule.ts`).
 */
export const LEITNER_RANGE: Record<LeitnerBox, string> = {
  1: 'under 2 days',
  2: '2 days to a week',
  3: '1–3 weeks',
  4: '3 weeks to 2 months',
  5: '2 months or more',
};

/** Short form of LEITNER_RANGE, for the box staircase. */
export const LEITNER_RANGE_SHORT: Record<LeitnerBox, string> = {
  1: '<2 days',
  2: '2d–1w',
  3: '1–3 wk',
  4: '3w–2mo',
  5: '2 mo+',
};

/** Short name of a writing status: "New", "Starting" ... "Mastered". */
export function leitnerName(status: LeitnerStatus): string {
  return status === null ? 'New' : LEITNER_NAMES[status];
}

/** One-line explanation of what a writing status means for the learner. */
export function leitnerDescription(status: LeitnerStatus): string {
  if (status === null) return 'Not practised yet';
  return `${LEITNER_NAMES[status]}: likely remembered for ${LEITNER_RANGE[status]}.`;
}

/** How kanji move between boxes, for help text (behind a ?). */
export const LEITNER_RULE =
  'Each pass spaces a kanji’s reviews further apart and it climbs as you keep remembering it; a fail brings it back tomorrow. Moving a kanji back to New keeps its flashcard.';

export type JlptFilter = 'all' | 'none' | JlptLevel;
export type GradeFilter = 'all' | KanjiGrade;
export type BoxFilter = 'all' | 'new' | LeitnerBox;

export interface KanjiFilters {
  jlpt: JlptFilter;
  grade: GradeFilter;
  box: BoxFilter;
  /** A custom list id, or 'all'. */
  list: 'all' | number;
}

export const NO_FILTERS: KanjiFilters = { jlpt: 'all', grade: 'all', box: 'all', list: 'all' };

export function gradeLabel(grade: number | null): string | null {
  if (grade === null) return null;
  if (grade === 9) return 'Jinmeiyō';
  if (grade === 8) return 'Secondary';
  return `Grade ${grade}`;
}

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
  radical_number: number;
  radical_name: string;
  components: string;
  /** From the user database (writing_progress); NULL when the kanji has never been practised. */
  leitner_box: number | null;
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
  /** The word's own level from Waller's lists (dictionary schema 9); NULL when on no list. */
  vocab_jlpt?: number | null;
  /** Rank among the core vocabulary (1-1500, scripts/etl/core.js); NULL outside it. */
  core_rank?: number | null;
  rank: number;
  conjugation: string | null;
  usage: number;
  /** Of `usage`, the occurrences written without kanji (dictionary schema 10). */
  kana_usage?: number;
  pitch: string | null;
  /** 1 = common word, 0 = less common (dictionary schema 7). */
  common?: number;
  /** Selected by queries that compute it (`knowledgeSql`). */
  knowledge?: string | null;
}

export interface KanjiWordRow extends WordRow {
  kanji_reading: string | null;
  reading_type: ReadingType | null;
  has_relations: number;
  in_list?: number;
}

export interface SentenceRow {
  id: number;
  japanese: string;
  english: string;
  surface: string;
  /** `sentences.quality` (0-100), when the query selects it. */
  quality?: number;
  /** `sentences.flags`, when the query selects it. */
  flags?: number;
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
  leitnerBox: LeitnerStatus;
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
  radicalNumber: number;
  /** English name of the Kangxi radical, from Unicode (e.g. 'water'). */
  radicalName: string;
  /** KanjiVG component hierarchy. */
  components: ComponentNode[];
  lookalikeIds: number[];
  frequency: number | null;
}

export interface ComponentNode {
  element: string;
  /** KanjiVG position, e.g. 'left', 'right', 'top', 'kamae'. */
  position?: string;
  radical?: boolean;
  phonetic?: boolean;
  children: ComponentNode[];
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
  /** Only on a meaning put first out of the dictionary's order (`utils/everydaySense.ts`): its own place; -1: words of ours. */
  moved?: number;
}

/** How well the learner knows a word (services/db/wordStates.ts). */
export type WordKnowledge = 'new' | 'learning' | 'known';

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
  /** The word's own level from Waller's JLPT lists; null when it is on none (shown instead of the estimate). */
  vocabJlpt: JlptLevel | null;
  /** Rank among the core vocabulary, the most used words of everyday sentences (1-1500, scripts/etl/core.js); absent outside it or when the query doesn't select it. */
  coreRank?: number;
  /** JMdict frequency bucket, lower = more common. */
  rank: number;
  /** JMdict code deciding how a verb or adjective conjugates (v5k, v1, adj-i, adj-na, vs, ...); null otherwise. */
  conjugation: string | null;
  /** Occurrences in the example-sentence corpus: how common the word is in everyday sentences. */
  usage: number;
  /**
   * Of `usage`, the occurrences written without kanji (止む as やんだ): how readily kana text is this word. Absent when
   * none (and for kana words).
   */
  kanaUsage?: number;
  /** Pitch accent downstep positions (0 = flat), most common first; empty when unknown. */
  pitch: number[];
  /**
   * False for the less common words (no common JMdict spelling): found by search, lists and imports, and
   * reviewed only when added to flashcards; drills, kanji pages and automatic new cards leave them out.
   */
  common?: boolean;
  /** Filled by queries that ask for it (word lists, the breakdown). */
  knowledge?: WordKnowledge;
}

/** A word as an example of one specific kanji, with the reading that kanji takes in it. */
export interface KanjiWord extends Word {
  /** As listed in the kanji's onyomi/kunyomi; null for jukujikun such as 今日. */
  kanjiReading: string | null;
  readingType: ReadingType | null;
  /** Has synonyms or antonyms (shown on its word sheet). */
  hasRelations: boolean;
  /** In one of the learner's lists or My words (filled by `getWordsForKanji`); the cue and card back lead with these. */
  inList?: boolean;
}

export interface ExampleSentence {
  id: number;
  japanese: string;
  english: string;
  /** How the word appears in the sentence (the cloze target). */
  surface: string;
  /** The sentence's quality score (0-100, docs/example-sentences.md 3), for ranking. */
  quality?: number;
  /** The sentence's `flags` bits (1 proverb, ...), when the query selects them. */
  flags?: number;
}

export interface KanjiDetails extends Kanji {
  words: KanjiWord[];
  lookalikes: KanjiSummary[];
  /** Components that are themselves dictionary kanji, for meanings and navigation. */
  componentKanji: KanjiSummary[];
  /** The learner's own note or mnemonic, if any. */
  note: string | null;
  /** Missed reviews (writing fails + flashcard "Again"); see TROUBLE_MIN_MISSES. */
  misses: number;
  /** Missed often and still in an early Leitner box. */
  isTrouble: boolean;
  /** The kanji's words that have synonyms or antonyms, most common first. */
  wordRelations: WordRelationSummary[];
}

/** A kanji counts as trouble after this many missed reviews while still in box 1 or 2. */
export const TROUBLE_MIN_MISSES = 4;
export const TROUBLE_MAX_BOX = 2;

export interface TroubleKanji extends KanjiSummary {
  misses: number;
}

/** User-authored sentence. `text` uses ruby bracket syntax, e.g. 私[わたし]は学生[がくせい]です. */
export interface CustomSentence {
  id: number;
  kanjiId: number;
  text: string;
  translation: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomList {
  id: number;
  name: string;
  createdAt: string;
  kanjiCount: number;
  wordCount: number;
}

/** A kanji of a word, with the reading it takes in that word (word_kanji). */
export interface WordKanji extends KanjiSummary {
  /** As listed in the kanji's onyomi/kunyomi (あたら.しい); null for jukujikun. */
  kanjiReading: string | null;
  readingType: ReadingType | null;
}

export interface WordDetails extends Word {
  kanji: WordKanji[];
  sentences: ExampleSentence[];
  /** Synonyms and antonyms by meaning (verbs and adjectives only; most relevant meaning first). */
  meanings: WordMeaning[];
  /** Other spellings of the same dictionary entry (分かる: 解る, 判る). */
  spellings: string[];
  /** For an intransitive verb, its transitive partners (開く -> 開ける). */
  transitive: RelatedWord[];
  /** For a transitive verb, its intransitive partners (開ける -> 開く). */
  intransitive: RelatedWord[];
  /** The learner's own note about the word, if any. */
  note: string | null;
  /** The learner's lists that contain the word. */
  lists: CustomList[];
}

/** A word linked as a synonym or antonym. */
export interface RelatedWord {
  id: number;
  word: string;
  reading: string;
  /** First gloss, for a compact label. */
  meaning: string;
  /** To show な-adjectives with their な. */
  conjugation: string | null;
}

/** A word with the synonyms and antonyms of all its meanings merged, for the kanji page. */
export interface WordRelationSummary {
  word: RelatedWord;
  synonyms: RelatedWord[];
  antonyms: RelatedWord[];
}

export interface WordMeaning {
  /** English definition of this meaning (Japanese when WordNet has no English one). */
  gloss: string;
  synonyms: RelatedWord[];
  antonyms: RelatedWord[];
}

export interface DashboardStats {
  totalKanji: number;
  joyoCount: number;
  jinmeiyoCount: number;
  /** Count per JLPT level, and how many of them are started; `null` level holds kanji outside the lists. */
  byJlpt: { level: JlptLevel | null; count: number; started: number }[];
  /** Kanji never practised. */
  newCount: number;
  byLeitnerBox: { box: LeitnerBox; count: number }[];
}
