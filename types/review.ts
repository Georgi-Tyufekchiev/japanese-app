import type { CardMemory } from '@/services/srs/fsrs';

import type { FuriganaSegment, JlptLevel, Kanji, KanjiSummary, LeitnerBox, LeitnerStatus, Word } from './kanji';

/**
 * Where a writing session draws its kanji from: due reviews and new kanji are both limited to it. A lesson is the
 * started kanji of a Minna no Nihongo lesson page (`services/db/lesson.ts`); only ever a route parameter, never saved.
 */
export type WritingSource =
  | { kind: 'all' }
  | { kind: 'jlpt'; level: JlptLevel }
  | { kind: 'list'; listId: number }
  | { kind: 'lesson'; lesson: number };

/**
 * A list as a setting points at it: by name, matched in any case (as sync matches lists), because list ids differ
 * between devices and change on every restore. A setting saved before names (2.17) holds the row id instead, read
 * while that list is still there (`findListByRef`, utils/listRefs.ts).
 */
export type ListRef = string | number;

/**
 * A writing source as settings keep it (`writing.source`, `ui.kanjiOfTheDaySource`): a list by `ListRef`, resolved
 * to this device's list id when used (`usableWritingSource`); a list that is gone reads as all kanji.
 */
export type WritingSourceSetting = Exclude<WritingSource, { kind: 'list' }> | { kind: 'list'; list: ListRef };

export interface WritingSettings {
  /** New kanji introduced per local day across all sessions. */
  dailyNewLimit: number;
  /** Move to the next kanji right after grading instead of showing the result first. */
  autoAdvance: boolean;
  /** Source used for the next session from the Review tab (a list by name: `usableWritingSource` before use). */
  source: WritingSourceSetting;
  /** After Reveal, point out strokes drawn backwards or out of order. */
  strokeFeedback: boolean;
  /** FSRS desired retention for writing reviews (0.8-0.97). */
  retention: number;
  /** Most due kanji reviewed a day (0: no limit); the rest wait, weakest first next time. */
  maxReviewsPerDay: number;
  /** Most forgotten kanji relearned a day (0: no limit); once a pile is bigger than that, the rest wait unmarked. */
  relearnPerDay: number;
  /** Fewer new kanji while many reviews are due (`newUnderBacklog`). */
  newWhenBacklog: boolean;
}

export const DEFAULT_WRITING_SETTINGS: WritingSettings = {
  dailyNewLimit: 5,
  autoAdvance: false,
  source: { kind: 'all' },
  strokeFeedback: true,
  retention: 0.9,
  maxReviewsPerDay: 0,
  relearnPerDay: 8,
  newWhenBacklog: true,
};

/** The highest daily review limit that can be set (writing or flashcards). */
export const MAX_REVIEWS_PER_DAY_MAX = 1000;

/** The highest number of forgotten kanji a day that can be set. */
export const RELEARN_PER_DAY_MAX = 50;

/** Under a backlog: past this many due reviews per daily new item, new ones are halved; past twice that, none come. */
export const BACKLOG_PER_NEW = 10;

/**
 * Today's new allowance while `due` reviews are waiting, with "fewer new under a backlog": a pile of reviews grows
 * faster than it shrinks if new items keep coming, which is when learners give up.
 */
export function newUnderBacklog(allowance: number, due: number, newPerDay: number): number {
  if (newPerDay <= 0) return allowance;
  const limit = BACKLOG_PER_NEW * newPerDay;
  if (due > 2 * limit) return 0;
  return due > limit ? Math.floor(allowance / 2) : allowance;
}

export const DAILY_NEW_LIMIT_MAX = 30;
/** Default items per "Practice more" round, after today's reviews are done (the learner picks each time). */
export const PRACTICE_ROUND = 20;

/**
 * A flashcard keeps slipping once it has been forgotten this many times (FSRS lapses): derived, never stored. The UI
 * says "keeps slipping" (amber, the target icon), never "leech" or "problem".
 */
export const SLIP_LAPSES = 6;
/** Largest practice round the learner can pick. */
export const PRACTICE_ROUND_MAX = 200;
/** Kanji added by "Learn more new kanji" beyond the daily limit. */
export const EXTRA_NEW_KANJI = 5;
/** Cards added by "Learn more new cards" beyond the daily limit. */
export const EXTRA_NEW_CARDS = 10;

export interface WritingQueue {
  /** Practised kanji due today, lowest box (weakest) first. */
  due: KanjiSummary[];
  /** Never-practised kanji, within today's remaining new-kanji allowance. */
  fresh: KanjiSummary[];
  /** New kanji already introduced today (counted against the daily limit). */
  newToday: number;
  /** Due kanji held back by the daily review limit or a pile (they wait for the next day). */
  waiting: number;
  /** How many more kanji may be forgotten today; null = no limit. */
  forgetsLeft: number | null;
}

export interface WritingReviewResult {
  from: LeitnerStatus;
  to: LeitnerBox;
  /** Days until the next writing review. */
  interval: number;
  undo: WritingUndo;
}

/** A writing review as it can be taken back: its review_log row, the kanji's progress and its card's due date before. */
export interface WritingUndo {
  kanjiId: number;
  logId: number;
  /** The writing_progress row before the review; null when the review started the kanji. */
  before: {
    box: number;
    updated_at: string;
    stability: number | null;
    difficulty: number | null;
    state: number | null;
    reps: number;
    lapses: number;
    last_review: string | null;
    due_date: string | null;
  } | null;
  /** The kanji flashcard's due date before a failure brought it forward; null when it wasn't moved. */
  cardDueBefore: string | null;
}

/** Practice never moves a kanji up: a miss sends it back to Starting, and a New kanji starts there. */
export interface WritingPracticeResult {
  from: LeitnerStatus;
  to: LeitnerBox;
  /** Days until the next writing review, when practice changed the kanji (a miss, or a New kanji started). */
  interval?: number;
  undo?: WritingUndo;
}

export function isWritingSource(value: unknown): value is WritingSource {
  if (typeof value !== 'object' || value === null) return false;
  const source = value as Record<string, unknown>;
  switch (source.kind) {
    case 'all':
      return true;
    case 'jlpt':
      return typeof source.level === 'number' && Number.isInteger(source.level) && source.level >= 1 && source.level <= 5;
    case 'list':
      return typeof source.listId === 'number' && Number.isInteger(source.listId);
    case 'lesson':
      return typeof source.lesson === 'number' && Number.isInteger(source.lesson) && source.lesson >= 1 && source.lesson <= 50;
    default:
      return false;
  }
}

/** Route-param form of a source: "all", "jlpt:5", "list:3" or "lesson:12". */
export function encodeWritingSource(source: WritingSource): string {
  switch (source.kind) {
    case 'jlpt':
      return `jlpt:${source.level}`;
    case 'list':
      return `list:${source.listId}`;
    case 'lesson':
      return `lesson:${source.lesson}`;
    default:
      return 'all';
  }
}

/** A ListRef as stored: a list's name, or (settings saved before names) its row id. */
export function isListRef(value: unknown): value is ListRef {
  return (typeof value === 'string' && value.trim().length > 0) || (typeof value === 'number' && Number.isInteger(value) && value > 0);
}

/**
 * A stored writing source, checked: `{ kind: 'list', list }` (a name), or the older `{ kind: 'list', listId }` read
 * as a ListRef by id; null when it is neither a source nor an old one.
 */
export function writingSourceSetting(value: unknown): WritingSourceSetting | null {
  if (typeof value !== 'object' || value === null) return null;
  const source = value as Record<string, unknown>;
  if (source.kind === 'list') {
    const list = source.list ?? source.listId;
    return isListRef(list) ? { kind: 'list', list } : null;
  }
  return isWritingSource(value) && value.kind !== 'list' ? value : null;
}

export function decodeWritingSource(value: string | undefined): WritingSource {
  const [kind, id] = (value ?? 'all').split(':');
  const candidate =
    kind === 'jlpt'
      ? { kind, level: Number(id) }
      : kind === 'list'
        ? { kind, listId: Number(id) }
        : kind === 'lesson'
          ? { kind, lesson: Number(id) }
          : { kind: 'all' };
  return isWritingSource(candidate) ? candidate : { kind: 'all' };
}

/**
 * How hard one drill item is, from its kanji's writing box (`levelForBox`, utils/drills.ts), never a setting. easy:
 * the kanji's reading and meaning shown as a clue, choices that look different, simple sentences. normal: the clue
 * behind a Hint button, one lookalike choice. hard: no clue, lookalike choices.
 */
export type DrillDifficulty = 'easy' | 'normal' | 'hard';

/** What a practice session can ask (docs/practice.md 2), in the order quotas take the remainder. */
export type PracticeFormat = 'flashcards' | 'produce' | 'reading' | 'listening' | 'cloze' | 'compounds';
export const PRACTICE_FORMATS: readonly PracticeFormat[] = ['flashcards', 'produce', 'reading', 'listening', 'cloze', 'compounds'];
/** Each format's name, as the Practice sheet's chips and the session's header say it. */
export const PRACTICE_FORMAT_LABELS: Record<PracticeFormat, string> = {
  flashcards: 'Flashcards',
  produce: 'English → Japanese',
  reading: 'Readings',
  listening: 'Listening',
  cloze: 'Fill the gap',
  compounds: 'Compounds',
};

export function isPracticeFormat(value: unknown): value is PracticeFormat {
  return typeof value === 'string' && (PRACTICE_FORMATS as readonly string[]).includes(value);
}

/**
 * Where practice draws from: the kanji the learner has started (common words of them only), My words, or some of the
 * learner's lists (their words, less common ones included, and the kanji cards of their kanji).
 */
export type PracticeSource = { kind: 'started' } | { kind: 'mine' } | { kind: 'lists'; listIds: number[] };

export function isPracticeSource(value: unknown): value is PracticeSource {
  if (typeof value !== 'object' || value === null) return false;
  const source = value as Record<string, unknown>;
  switch (source.kind) {
    case 'started':
    case 'mine':
      return true;
    case 'lists':
      return Array.isArray(source.listIds) && source.listIds.every((id) => typeof id === 'number' && Number.isInteger(id));
    default:
      return false;
  }
}

/** A practice source as the `drills` setting keeps it: lists by `ListRef` (names), resolved by `getDrillSettings`. */
export type PracticeSourceSetting = Exclude<PracticeSource, { kind: 'lists' }> | { kind: 'lists'; lists: ListRef[] };

/** A stored practice source, checked: lists by name, or the older `listIds`; null when it is neither. */
export function practiceSourceSetting(value: unknown): PracticeSourceSetting | null {
  if (typeof value !== 'object' || value === null) return null;
  const source = value as Record<string, unknown>;
  if (source.kind === 'started' || source.kind === 'mine') return { kind: source.kind };
  if (source.kind !== 'lists') return null;
  const lists = source.lists ?? source.listIds;
  return Array.isArray(lists) && lists.every(isListRef) ? { kind: 'lists', lists } : null;
}

/** Practice's quick counts, and the most a session or a ready count holds. */
export const PRACTICE_COUNTS: readonly number[] = [5, 10, 20, 30, 50];
export const PRACTICE_COUNT_MAX = 50;

/** The Practice sheet's choices, remembered in the `drills` setting (an old `{ difficulty }` object reads as the defaults). */
export interface DrillSettings {
  source: PracticeSource;
  formats: PracticeFormat[];
  count: number;
}

export const DEFAULT_DRILL_SETTINGS: DrillSettings = {
  source: { kind: 'started' },
  formats: [...PRACTICE_FORMATS],
  count: 20,
};

/** What a drill is asked for (services/db/drills.ts). */
export interface DrillRequest {
  count: number;
  source: PracticeSource;
  /** Word ids missed lately, most recent first: asked before the rest of the pool, as long as the source holds them. */
  prefer?: readonly number[];
  /** Word ids already taken (this session): never asked. */
  exclude?: readonly number[];
}

/** How many items each format has ready for a source (`getPracticeReady`), each at most PRACTICE_COUNT_MAX. */
export type PracticeReady = Record<PracticeFormat, number>;

/** A word for the compound drill, with every kanji it is written with (stroke data included). */
export interface CompoundItem {
  word: Word;
  kanji: Kanji[];
  /** From the word's weakest kanji's box: the clue shown (easy), behind a Hint (normal) or none (hard). */
  level: DrillDifficulty;
}

/** A reading question: a word written in kanji and four readings to choose from (one right). */
export interface ReadingItem {
  word: Word;
  /** Readings in hiragana, shuffled. */
  choices: string[];
  /** All choices are shown with な: the word is a な-adjective and so is every wrong choice. Otherwise plain readings. */
  choicesNa: boolean;
  /** From the word's weakest kanji's box: the wrong readings (other words' on easy, the word's kanji read another way on hard) and the meaning shown until answered (not on hard). */
  level: DrillDifficulty;
}

/** A listening question: the word is spoken; choose it among four written words. */
export interface ListeningItem {
  word: Word;
  /** The word and three others, shuffled. */
  choices: Word[];
  /** From the word's weakest kanji's box: how alike the other words are, and the meanings shown under the choices (easy). */
  level: DrillDifficulty;
}

/** A cloze question: pick (or write) the kanji hidden in a word or example sentence. */
export interface ClozeItem {
  word: Word;
  /** The hidden kanji, with stroke data for answering by hand. */
  target: Kanji;
  /**
   * Example sentence with the target masked inside the word; null when none is short enough. `englishAi`: the English of
   * a saved line was translated by the AI on the PC, so it is shown with a ✦.
   */
  sentence: { masked: string; english: string; englishAi?: boolean } | null;
  /** The target and lookalike distractors, shuffled. */
  choices: string[];
  /** From the hidden kanji's box: the clue, the lookalike choices and the sentence's length and kanji. */
  level: DrillDifficulty;
}

export type CardKind = 'kanji' | 'word';
/** A card as stored: 'wordprod' is a word's English -> Japanese card, with a memory of its own (services/db/flashcards.ts). */
export type StoredCardKind = CardKind | 'wordprod';

export interface FlashcardSettings {
  /**
   * Kanji cards seen for the first time per local day (the Kanji queue). Until November 2026 the queue also brought in common
   * words of started kanji (a stored `includeWords` setting, now ignored): the app no longer adds words by itself.
   */
  newPerDay: number;
  /** FSRS desired retention: the chance of remembering a card when it comes up (0.8-0.97). */
  retention: number;
  /** My words seen for the first time per local day: a limit of their own, separate from `newPerDay`. */
  myWordsNewPerDay: number;
  /** Word cards sometimes ask by ear: hear the word, recall its meaning (`cardStyle`). */
  listeningCards: boolean;
  /**
   * English -> Japanese: a word whose reading card is stable also gets a card asking the other way, with a memory
   * of its own (`wordprod`, services/db/flashcards.ts). Before 2.8.0 this only made the reading card ask that way
   * sometimes; a saved `false` stays off.
   */
  productionCards: boolean;
  /** The production cards' desired retention, lower than the reading cards' so they cost little. */
  productionRetention: number;
  /** Most production reviews a day, as a percent of the day's reading reviews (0: no limit). */
  productionShare: number;
  /** A word counts as known only when its production card is stable too (`knowledgeSql`). */
  knownNeedsProduction: boolean;
  /** Most due cards reviewed a day, the Kanji and Words queues together (0: no limit); the rest wait, weakest first next time. */
  maxReviewsPerDay: number;
  /** Fewer new cards while many reviews are due (`newUnderBacklog`). */
  newWhenBacklog: boolean;
  /**
   * The lists whose kanji and words reviews take first (writing, Kanji and Words queues: due, new and Practice more),
   * by name, as sync matches lists: every list (`'all'`, the default), the named ones, or none (`[]`).
   */
  priorityLists: PriorityLists;
}

/** Lists that reviews take first: all of the learner's lists, or these by name (none: `[]`). */
export type PriorityLists = 'all' | string[];

/** The priority lists as this device's list ids (`priorityListIds`): every list, or the named ones found here. */
export type PriorityListIds = 'all' | readonly number[];

export const DEFAULT_FLASHCARD_SETTINGS: FlashcardSettings = {
  newPerDay: 10,
  retention: 0.9,
  myWordsNewPerDay: 10,
  listeningCards: false,
  productionCards: true,
  productionRetention: 0.8,
  productionShare: 25,
  knownNeedsProduction: false,
  maxReviewsPerDay: 0,
  newWhenBacklog: true,
  priorityLists: 'all',
};

/**
 * How a word card asks: see the word (read), hear it (listen), see its meaning (produce), or see it in the line the
 * learner saved it from (context).
 */
export type CardStyle = 'read' | 'listen' | 'produce' | 'context';
/** Stability (days) a word's reading card needs before it also gets an English -> Japanese card. */
export const PRODUCTION_GATE_DAYS = 7;
/** The production target's range (lower than the reading cards' RETENTION_RANGE). */
export const PRODUCTION_RETENTION_RANGE = [0.7, 0.97] as const;
/** Production reviews a day the share cap always allows, however few reading reviews there are. */
export const PRODUCTION_MIN_PER_DAY = 5;
/** Largest share of production reviews, in percent. */
export const PRODUCTION_SHARE_MAX = 100;

/**
 * The style of a card's front this time. Kanji cards and new cards are always read; with listening and/or
 * production cards on, and for a word with a saved line (context), a word card takes turns through the styles from
 * one review to the next, so the same word is met every way while keeping one FSRS memory (the reviews aren't
 * doubled).
 */
export function cardStyle(
  card: Pick<Flashcard, 'kind' | 'memory' | 'hasSavedLine' | 'produce'>,
  settings: Pick<FlashcardSettings, 'listeningCards'>,
): CardStyle {
  if (card.produce) return 'produce';
  if (card.kind !== 'word' || !card.memory) return 'read';
  const styles: CardStyle[] = ['read'];
  if (settings.listeningCards) styles.push('listen');
  if (card.hasSavedLine) styles.push('context');
  return styles[card.memory.reps % styles.length];
}

/**
 * Two decks share the flashcard scheduler, shown as two queues: `main` (Kanji: the recognition cards of started
 * kanji) and `mine` (Words: My words, the words the learner added or put in a list, any dictionary word). Each has
 * its own new-card limit, so neither crowds out the other. A word card outside My words belongs to neither.
 */
export type FlashcardDeck = 'main' | 'mine';
export const FLASHCARD_NEW_MAX = 50;

/** A card in a session: its FSRS memory (null for a new card) and what is on its front. */
export interface Flashcard {
  kind: CardKind;
  /** Kanji code point or word id. */
  refId: number;
  /** Kanji literal, or the word as it is usually written: あなた, not 貴方 (`displayForm`). */
  label: string;
  /** Word cards whose label is in kana for that reason: the word in kanji (its saved line may have it so). */
  written?: string;
  /** Word cards: the reading and JMdict conjugation class (null for kanji cards). */
  reading: string | null;
  conjugation: string | null;
  /** Word cards: furigana over the word (the front's hint) and the first meaning (production cards). */
  furigana: FuriganaSegment[];
  meaning: string | null;
  /** What FSRS knows about the card; null for a card never reviewed. */
  memory: CardMemory | null;
  isNew: boolean;
  /** The word's English -> Japanese card (`wordprod`): its own memory, always asked with the meaning as the prompt. */
  produce?: boolean;
  /** Not due yet, shown to top up a mixed review: rated as practice, never moved further out. */
  practice?: boolean;
  /** Word cards: the learner saved a line for this word (docs/pc-reader.md 5.2), so it can be asked in context. */
  hasSavedLine?: boolean;
  /** In a session: a new card's introduction (shown in full, not rated), before its first test (utils/introductions.ts). */
  intro?: boolean;
}

/**
 * How many of each kind a mixed review holds, and the lists its verbs and adjectives come from: this device's list
 * ids, stored by name (`getMixSettings`).
 */
export interface MixSettings {
  kanji: number;
  verbs: number;
  adjectives: number;
  /** List the verbs come from; null until one is picked. */
  verbListId: number | null;
  /** List the adjectives come from; null until one is picked. */
  adjectiveListId: number | null;
  /** More lists, each with its own word count; every word of the list counts (verbs, adjectives, nouns). */
  extraLists: MixExtraList[];
}

export interface MixExtraList {
  listId: number;
  count: number;
}

/** What a mixed review holds: the cards of each kind, and per extra list (in `MixSettings.extraLists` order). */
export interface MixedCards {
  kanji: Flashcard[];
  verbs: Flashcard[];
  adjectives: Flashcard[];
  extras: Flashcard[][];
}

export const DEFAULT_MIX_SETTINGS: MixSettings = {
  kanji: 10,
  verbs: 5,
  adjectives: 5,
  verbListId: null,
  adjectiveListId: null,
  extraLists: [],
};
/** Largest count of one kind in a mixed review. */
export const MIX_KIND_MAX = 100;
/** Most extra lists in a mixed review. */
export const MIX_EXTRA_LISTS_MAX = 8;

export interface FlashcardQueue {
  due: Flashcard[];
  fresh: Flashcard[];
  /** Cards first reviewed today (counted against the daily new-card limit). */
  newToday: number;
  /** Due cards held back by the daily review limit (they wait for the next day). */
  waiting: number;
}

export interface FlashcardReviewResult {
  /** The card's memory after the review (a card marked Again returns in the session with it). */
  memory: CardMemory;
  interval: number;
  /** Local date YYYY-MM-DD. */
  dueDate: string;
  lapsed: boolean;
  /** What `undoFlashcardReview` needs to take this review back. */
  undo: FlashcardUndo;
}

/** A flashcard review as it can be taken back: the review_log row it wrote and the card's row before it. */
export interface FlashcardUndo {
  kind: CardKind;
  /** The word's English -> Japanese card. */
  produce?: boolean;
  refId: number;
  logId: number;
  /** The card's scheduling columns before the review; null when the review made the card. */
  before: {
    repetition: number;
    interval: number;
    stability: number | null;
    difficulty: number | null;
    state: number | null;
    due_date: string;
    lapses: number;
    last_reviewed_at: string | null;
  } | null;
}

export interface ForecastDay {
  /** Local date YYYY-MM-DD. */
  date: string;
  count: number;
}
