import { addLocalDays, inLocalDay, localDateString } from '@/services/srs/dates';
import {
  DEFAULT_RETENTION,
  RATING_QUALITY,
  ratingFromQuality,
  replayReviews,
  RETENTION_RANGE,
  retrievability,
  scheduleReview,
  type CardMemory,
  type Rating,
  type SchedulerOptions,
} from '@/services/srs/fsrs';
import {
  DEFAULT_FLASHCARD_SETTINGS,
  DEFAULT_MIX_SETTINGS,
  FLASHCARD_NEW_MAX,
  MAX_REVIEWS_PER_DAY_MAX,
  MIX_EXTRA_LISTS_MAX,
  MIX_KIND_MAX,
  newUnderBacklog,
  PRODUCTION_GATE_DAYS,
  PRODUCTION_MIN_PER_DAY,
  PRODUCTION_RETENTION_RANGE,
  PRODUCTION_SHARE_MAX,
  PRACTICE_ROUND,
  isListRef,
  SLIP_LAPSES,
  type CardKind,
  type CardStyle,
  type FlashcardDeck,
  type Flashcard,
  type FlashcardQueue,
  type FlashcardReviewResult,
  type FlashcardSettings,
  type FlashcardUndo,
  type ListRef,
  type ForecastDay,
  type MixedCards,
  type MixExtraList,
  type MixSettings,
  type PracticeSource,
  type PriorityListIds,
  type PriorityLists,
  type StoredCardKind,
} from '@/types/review';
import type { FuriganaSegment, Sense } from '@/types/kanji';
import { everydayFirst } from '@/utils/everydaySense';
import { usuallyKana } from '@/utils/grammarNotes';
import { findListByRef } from '@/utils/listRefs';

import { getDatabase } from './connection';
import { updateRowsInBulk } from './bulkUpdate';
import type { BindValue, Database } from './dbTypes';
import { parametersFor } from './fsrsParameters';
import { markMemoriesToReplay } from './memoryReplay';
import {
  getNamedLists,
  getPriorityListIds,
  inPriorityKanjiSql,
  inPriorityWordSql,
  priorityListIds as resolvePriorityLists,
  priorityListsSetting,
  sourceKanjiSql,
  sourceWordsSql,
} from './practiceSource';
import { recordDeletion, writingResetAtSql } from './tombstones';
import { runInTransactionAsync } from './transaction';
import { boolSetting, intSetting, numberSetting, readSettingObject, writeSettingObject } from './settings';

/**
 * FSRS flashcards (recognition: see the kanji or word, recall readings and meaning). Writing practice
 * is the separate Leitner system. A card row is created on its first review; until then, started kanji
 * (the Kanji queue) and My words (the Words queue) are "new" candidates, each gated by a daily limit.
 * The app never makes word cards by itself: a word card is scheduled only while its word is in My words
 * (`scheduledCardSql`); outside it, the card keeps its memory and log and waits.
 */

const SETTINGS_KEY = 'flashcards';

export async function getFlashcardSettings(): Promise<FlashcardSettings> {
  const stored = await readSettingObject(SETTINGS_KEY);
  return {
    newPerDay: intSetting(stored.newPerDay, 0, FLASHCARD_NEW_MAX, DEFAULT_FLASHCARD_SETTINGS.newPerDay),
    retention: numberSetting(stored.retention, ...RETENTION_RANGE, DEFAULT_RETENTION),
    myWordsNewPerDay: intSetting(
      stored.myWordsNewPerDay,
      0,
      FLASHCARD_NEW_MAX,
      DEFAULT_FLASHCARD_SETTINGS.myWordsNewPerDay,
    ),
    listeningCards: boolSetting(stored.listeningCards, DEFAULT_FLASHCARD_SETTINGS.listeningCards),
    productionCards: boolSetting(stored.productionCards, DEFAULT_FLASHCARD_SETTINGS.productionCards),
    productionRetention: numberSetting(
      stored.productionRetention,
      ...PRODUCTION_RETENTION_RANGE,
      DEFAULT_FLASHCARD_SETTINGS.productionRetention,
    ),
    productionShare: intSetting(stored.productionShare, 0, PRODUCTION_SHARE_MAX, DEFAULT_FLASHCARD_SETTINGS.productionShare),
    knownNeedsProduction: boolSetting(stored.knownNeedsProduction, DEFAULT_FLASHCARD_SETTINGS.knownNeedsProduction),
    maxReviewsPerDay: intSetting(
      stored.maxReviewsPerDay,
      0,
      MAX_REVIEWS_PER_DAY_MAX,
      DEFAULT_FLASHCARD_SETTINGS.maxReviewsPerDay,
    ),
    newWhenBacklog: boolSetting(stored.newWhenBacklog, DEFAULT_FLASHCARD_SETTINGS.newWhenBacklog),
    priorityLists: priorityListsSetting(stored.priorityLists),
  };
}

export async function updateFlashcardSettings(changes: Partial<FlashcardSettings>): Promise<FlashcardSettings> {
  const next = { ...(await getFlashcardSettings()), ...changes };
  await writeSettingObject(SETTINGS_KEY, next);
  return next;
}

interface CardRow {
  kind: CardKind;
  ref_id: number;
  label: string;
  /** Word cards: the word's reading and conjugation class (to show a verb in its ます form). */
  reading?: string | null;
  conjugation?: string | null;
  /** Word cards: furigana segments and senses (JSON), for hints and production cards. */
  furigana?: string | null;
  senses?: string | null;
  /** Word cards: 1 when the learner saved a line for the word. */
  has_saved_line?: number | null;
  /** 1 when the kanji or word is in one of the learner's lists (due rows only). */
  in_list?: number | null;
  /** The card's FSRS memory; all null for a card without a row yet (or not rebuilt yet). */
  stability?: number | null;
  difficulty?: number | null;
  state?: number | null;
  repetition?: number | null;
  lapses?: number | null;
  last_reviewed_at?: string | null;
}

/** The columns a card row needs for `toFlashcard` (alias `c` for srs_cards). */
const MEMORY_COLUMNS = 'c.stability, c.difficulty, c.state, c.repetition, c.lapses, c.last_reviewed_at';

function memoryOf(row: CardRow): CardMemory | null {
  if (row.stability == null || row.difficulty == null || row.state == null || !row.last_reviewed_at) return null;
  return {
    stability: row.stability,
    difficulty: row.difficulty,
    state: row.state,
    reps: row.repetition ?? 0,
    lapses: row.lapses ?? 0,
    lastReview: row.last_reviewed_at,
  };
}

/** Furigana segments from their JSON column; empty if unreadable. */
function parseFurigana(json: string | null | undefined): FuriganaSegment[] {
  try {
    const value: unknown = JSON.parse(json ?? '[]');
    return Array.isArray(value)
      ? value.filter(
          (s): s is FuriganaSegment =>
            typeof s === 'object' && s !== null && typeof (s as FuriganaSegment).text === 'string',
        )
      : [];
  } catch {
    return [];
  }
}

/** The glosses of the meaning a word is shown with everywhere (`everydayFirst`), for a production card's prompt. */
function firstMeaning(row: CardRow): string | null {
  try {
    const senses: unknown = JSON.parse(row.senses ?? '[]');
    const shown = Array.isArray(senses) ? everydayFirst({ word: row.label, reading: row.reading ?? row.label }, senses as Sense[]) : [];
    const glosses: unknown = shown[0]?.glosses;
    return Array.isArray(glosses) ? glosses.filter((g) => typeof g === 'string').slice(0, 3).join('; ') || null : null;
  } catch {
    return null;
  }
}

/** JMdict's 'uk' on the first sense, as `usuallyKana`; false for senses that cannot be read. */
function writtenInKana(row: CardRow): boolean {
  if (row.kind !== 'word' || !row.reading || row.reading === row.label) return false;
  try {
    return usuallyKana(JSON.parse(row.senses ?? '[]') as Sense[]);
  } catch {
    return false;
  }
}

function toFlashcard(row: CardRow, isNew: boolean): Flashcard {
  const kana = writtenInKana(row);
  return {
    kind: row.kind,
    refId: row.ref_id,
    // A word usually written in kana is asked in kana: 貴方 is not how あなた is met, in a song or in a book.
    label: kana ? (row.reading as string) : row.label,
    ...(kana ? { written: row.label } : {}),
    reading: row.reading ?? null,
    conjugation: row.conjugation ?? null,
    furigana: row.kind === 'word' && !kana ? parseFurigana(row.furigana) : [],
    meaning: row.kind === 'word' ? firstMeaning(row) : null,
    memory: memoryOf(row),
    isNew,
    ...(row.has_saved_line ? { hasSavedLine: true } : {}),
  };
}

/** SQL: 1 when the learner saved a line for the word whose id is `wordId` (an SQL expression). */
const hasSavedLineSql = (wordId: string) => `EXISTS (SELECT 1 FROM mined_sentences ms WHERE ms.word_id = ${wordId})`;
/** The same for a card row (alias `c`): only word cards have saved lines. */
const CARD_SAVED_LINE = `(c.kind = 'word' AND ${hasSavedLineSql('c.ref_id')}) AS has_saved_line`;

/** How cards are scheduled: the desired retention and the (optimized or default) parameters. */
export async function flashcardScheduling(kind: StoredCardKind = 'word'): Promise<SchedulerOptions> {
  const [settings, parameters] = await Promise.all([getFlashcardSettings(), parametersFor('flashcards')]);
  return schedulingOf(settings, parameters, kind);
}

function schedulingOf(settings: FlashcardSettings, parameters: SchedulerOptions['parameters'], kind: StoredCardKind): SchedulerOptions {
  return { retention: kind === 'wordprod' ? settings.productionRetention : settings.retention, parameters, holdSameDay: true };
}

/** The schedulings of reading cards and of English -> Japanese cards from one read of the settings (a replay needs both). */
async function flashcardSchedulings(): Promise<{ reading: SchedulerOptions; production: SchedulerOptions }> {
  const [settings, parameters] = await Promise.all([getFlashcardSettings(), parametersFor('flashcards')]);
  return { reading: schedulingOf(settings, parameters, 'word'), production: schedulingOf(settings, parameters, 'wordprod') };
}

/** The fuzz seed of a card. */
export function flashcardSeed(kind: StoredCardKind, refId: number): string {
  return `${kind}:${refId}`;
}

/** The kind a card is stored under: a word's English -> Japanese card has its own. */
export const storedKind = (kind: CardKind, produce?: boolean): StoredCardKind => (kind === 'word' && produce ? 'wordprod' : kind);

/**
 * A card's logged reviews, oldest first: a kanji card's `flashcard` reviews, a word card's own `flashcard` reviews
 * since the card was made (one taken out of My words loses its card but keeps its log), and a production card's
 * `produce` reviews. The two directions are never mixed, so neither replay can damage the other's memory.
 */
export async function loggedReviews(
  db: Pick<Database, 'getAllAsync'>,
  kind: StoredCardKind,
  refId: number,
  createdAt: string,
): Promise<LoggedReview[]> {
  const where =
    kind === 'kanji' ? "mode = 'flashcard' AND kanji_id = ?" : `mode = '${kind === 'wordprod' ? 'produce' : 'flashcard'}' AND word_id = ? AND reviewed_at >= ?`;
  return db.getAllAsync<LoggedReview>(
    `SELECT grade AS quality, reviewed_at AS reviewedAt FROM review_log WHERE ${where} ORDER BY reviewed_at, id`,
    ...(kind === 'kanji' ? [refId] : [refId, createdAt]),
  );
}

interface LoggedReview {
  quality: number;
  reviewedAt: string;
}

/** Fewer cards than this read their own log (one query each); more read the whole flashcard log once. */
const BULK_LOG_FROM = 25;

/**
 * `loggedReviews` for many cards at once (docs/db-performance.md D3): the flashcard and produce log read in one query
 * and grouped in JavaScript the same way, keyed by the card's row id. A kanji card gets every `flashcard` review of the
 * kanji; a word card its `flashcard` reviews, a production card its `produce` reviews, of the word from the card's
 * `created_at` on; always oldest first. The two functions are tested against each other.
 */
export async function loggedReviewsByCard(
  db: Pick<Database, 'getAllAsync'>,
  cards: readonly { id: number; kind: StoredCardKind; ref_id: number; created_at: string }[],
): Promise<Map<number, LoggedReview[]>> {
  const byCard = new Map<number, LoggedReview[]>();
  if (cards.length < BULK_LOG_FROM) {
    for (const card of cards) byCard.set(card.id, await loggedReviews(db, card.kind, card.ref_id, card.created_at));
    return byCard;
  }
  const rows = await db.getAllAsync<CardLogRow>(
    `SELECT kanji_id, word_id, mode, grade, reviewed_at FROM review_log
      WHERE mode IN ('flashcard', 'produce') ORDER BY reviewed_at, id`,
  );
  return groupCardLog(rows, cards, byCard);
}

/**
 * `loggedReviewsByCard` in one statement however few the cards: the flashcard and produce log of their kanji and words
 * only (a sync replaying the cards its diff changed, `replayFlashcardsIn`).
 */
async function loggedReviewsOfCards(
  db: Pick<Database, 'getAllAsync'>,
  cards: readonly { id: number; kind: StoredCardKind; ref_id: number; created_at: string }[],
): Promise<Map<number, LoggedReview[]>> {
  const rows = await db.getAllAsync<CardLogRow>(
    `SELECT kanji_id, word_id, mode, grade, reviewed_at FROM review_log
      WHERE mode IN ('flashcard', 'produce')
        AND (kanji_id IN (SELECT value FROM json_each(?)) OR word_id IN (SELECT value FROM json_each(?)))
      ORDER BY reviewed_at, id`,
    JSON.stringify(cards.filter((c) => c.kind === 'kanji').map((c) => c.ref_id)),
    JSON.stringify(cards.filter((c) => c.kind !== 'kanji').map((c) => c.ref_id)),
  );
  return groupCardLog(rows, cards, new Map());
}

/** A flashcard or produce review as the bulk reads get it. */
interface CardLogRow {
  kanji_id: number | null;
  word_id: number | null;
  mode: string;
  grade: number;
  reviewed_at: string;
}

/** Log rows (oldest first) grouped by card into `byCard`, as `loggedReviews` reads each card's. */
function groupCardLog(
  rows: readonly CardLogRow[],
  cards: readonly { id: number; kind: StoredCardKind; ref_id: number; created_at: string }[],
  byCard: Map<number, LoggedReview[]>,
): Map<number, LoggedReview[]> {
  const ofKanji = new Map<number, LoggedReview[]>();
  const ofWord = new Map<string, LoggedReview[]>();
  const add = <K,>(map: Map<K, LoggedReview[]>, key: K, review: LoggedReview) => {
    const list = map.get(key);
    if (list) list.push(review);
    else map.set(key, [review]);
  };
  for (const row of rows) {
    const review = { quality: row.grade, reviewedAt: row.reviewed_at };
    if (row.mode === 'flashcard' && row.kanji_id !== null) add(ofKanji, row.kanji_id, review);
    if (row.word_id !== null) add(ofWord, `${row.mode}:${row.word_id}`, review);
  }
  for (const card of cards) {
    if (card.kind === 'kanji') {
      byCard.set(card.id, ofKanji.get(card.ref_id) ?? []);
    } else {
      const all = ofWord.get(`${card.kind === 'wordprod' ? 'produce' : 'flashcard'}:${card.ref_id}`) ?? [];
      byCard.set(card.id, all.filter((r) => r.reviewedAt >= card.created_at));
    }
  }
  return byCard;
}

/** When each kanji's writing last failed (`mode = 'writing'`, grade 0), for the kanji that failed at all. */
async function lastWritingFailures(db: Pick<Database, 'getAllAsync'>): Promise<Map<number, string>> {
  const rows = await db.getAllAsync<{ kanji_id: number; at: string }>(
    "SELECT kanji_id, MAX(reviewed_at) AS at FROM review_log WHERE mode = 'writing' AND grade = 0 GROUP BY kanji_id",
  );
  return new Map(rows.map((r) => [r.kanji_id, r.at]));
}

/** The columns a replay writes to a card, in the order of the rows `updateRowsInBulk` takes (after the key). */
const REPLAYED_COLUMNS = ['stability', 'difficulty', 'state', 'repetition', 'interval', 'lapses', 'last_reviewed_at', 'due_date'] as const;

/**
 * Siblings are buried, as in Anki: a kanji whose writing was reviewed today waits for tomorrow as a
 * flashcard (the writing prompt has just shown its meaning and readings, so recalling them now would be a
 * free pass that inflates its memory). SQL condition on a kanji id expression.
 */
function notWrittenToday(kanjiId: string, today: string): string {
  return `NOT EXISTS (SELECT 1 FROM review_log r WHERE r.mode = 'writing' AND r.kanji_id = ${kanjiId}
                        AND ${inLocalDay('r.reviewed_at', today)})`;
}

/**
 * SQL condition (`today` is the local date): the reading card (alias `c`) is not held back by a sibling today: a kanji
 * card whose writing was reviewed today (`notWrittenToday`), or a word's reading card whose English -> Japanese card
 * was rated today (the two directions never meet on one day). The queues, Practice more and the slipping cards all
 * keep to it, so a card is never asked (or rated) on a day its sibling has just shown its answer.
 */
function notHeldBySibling(today: string): string {
  return `(c.kind != 'kanji' OR ${notWrittenToday('c.ref_id', today)})
        AND (c.kind != 'word' OR NOT EXISTS (SELECT 1 FROM srs_cards p
                                              WHERE p.kind = 'wordprod' AND p.ref_id = c.ref_id
                                                AND ${inLocalDay('p.last_reviewed_at', today)}))`;
}

/**
 * SQL condition (`today` is the local date): the card (alias `alias`) was not rated today. Practice leaves those
 * out: only the day's first rating moves a card's memory (`holdSameDay`), so practising one again would teach nothing.
 */
function notReviewedToday(alias: string, today: string): string {
  return `(${alias}.last_reviewed_at IS NULL OR NOT ${inLocalDay(`${alias}.last_reviewed_at`, today)})`;
}

/** SQL: the word id expression `wordId` is in My words. */
const inMyWordsSql = (wordId: string) => `${wordId} IN (SELECT word_id FROM my_words)`;

/** SQL: the learner has not marked the word known (`word_states`). */
const notKnownSql = (wordId: string) => `${wordId} NOT IN (SELECT word_id FROM word_states WHERE state = 'known')`;

/**
 * SQL: the card (alias `alias` of srs_cards) is scheduled: a kanji card, or a word's card (either direction) while
 * the word is in My words and not marked known (marked not known, or the mark undone, it is back with its memory). Every query that counts, lists or forecasts cards to review goes through this (or
 * `inDeck`, built on it). A word card outside My words (one the app made by itself until November 2026, or one taken out of My words)
 * is never deleted by it: its memory and log stay, and it comes back with them when the word joins My words.
 */
export const scheduledCardSql = (alias = 'c'): string =>
  `(${alias}.kind = 'kanji' OR (${inMyWordsSql(`${alias}.ref_id`)} AND ${notKnownSql(`${alias}.ref_id`)}))`;

/** SQL condition: the reading card (alias `c`) belongs to the deck: kanji cards (`main`), or My words' word cards. */
function inDeck(deck: FlashcardDeck): string {
  return deck === 'mine' ? `(c.kind = 'word' AND ${inMyWordsSql('c.ref_id')})` : "c.kind = 'kanji'";
}

/** SQL: 1 when the card (alias `c`) is a kanji or word in one of the priority lists. */
const cardInListSql = (lists: PriorityListIds) =>
  `(CASE WHEN c.kind = 'kanji' THEN ${inPriorityKanjiSql('c.ref_id', lists)} ELSE ${inPriorityWordSql('c.ref_id', lists)} END)`;

/**
 * Whether a card was rated on `today` (its `last_reviewed_at`). A due card rated today (Again) is due again the same
 * day but takes no room in the review limit or the share: its first rating is counted among the day's reviews (or the
 * new cards), and a repeat does not move its memory (`holdSameDay`).
 */
const ratedOn = (lastReviewedAt: string | null | undefined, today: string) =>
  !!lastReviewedAt && localDateString(new Date(lastReviewedAt)) === today;

/** The cards in the priority lists first, each part keeping its order (the lists are what the learner is studying). */
function listsFirst(cards: Flashcard[], listed: ReadonlySet<string>): Flashcard[] {
  const key = (c: Flashcard) => `${c.kind}:${c.refId}`;
  return [...cards.filter((c) => listed.has(key(c))), ...cards.filter((c) => !listed.has(key(c)))];
}

/** Due cards with the ones most likely forgotten first (after a break, those matter most). */
function weakestFirst(cards: Flashcard[], now: Date, options: SchedulerOptions): Flashcard[] {
  const recall = new Map(cards.map((c) => [c, retrievability(c.memory, now, options)]));
  return [...cards].sort((a, b) => (recall.get(a) ?? 0) - (recall.get(b) ?? 0));
}

/** Both decks' cards whose first review was on `now`'s local day, in one statement (the day asks for them together). */
async function countNewByDeck(now: Date): Promise<Record<FlashcardDeck, number>> {
  const row = await getDatabase().getFirstAsync<{ main: number; mine: number }>(
    `SELECT COALESCE(SUM(CASE WHEN ${inDeck('main')} THEN 1 ELSE 0 END), 0) AS main,
            COALESCE(SUM(CASE WHEN ${inDeck('mine')} THEN 1 ELSE 0 END), 0) AS mine
       FROM srs_cards c WHERE c.kind != 'wordprod' AND ${inLocalDay('c.created_at', localDateString(now))}`,
  );
  return { main: row?.main ?? 0, mine: row?.mine ?? 0 };
}

function newPerDay(settings: FlashcardSettings, deck: FlashcardDeck): number {
  return deck === 'mine' ? settings.myWordsNewPerDay : settings.newPerDay;
}

/** The deck's cards due on `today`, oldest due first (a kanji whose writing was reviewed today waits). */
function dueRowsOf(deck: FlashcardDeck, today: string, lists: PriorityListIds): Promise<CardRow[]> {
  return getDatabase().getAllAsync<CardRow>(
    `SELECT c.kind, c.ref_id, COALESCE(k.literal, w.word) AS label, w.reading, w.conjugation, w.furigana, w.senses, ${MEMORY_COLUMNS},
              ${CARD_SAVED_LINE}, ${cardInListSql(lists)} AS in_list
       FROM srs_cards c
       LEFT JOIN kanji k ON c.kind = 'kanji' AND k.id = c.ref_id
       LEFT JOIN words w ON c.kind = 'word' AND w.id = c.ref_id
      WHERE c.due_date <= ? AND COALESCE(k.literal, w.word) IS NOT NULL
        AND ${notHeldBySibling(today)}
        AND ${inDeck(deck)} AND ${scheduledCardSql('c')}
      ORDER BY c.due_date, c.id`,
    today,
  );
}

/**
 * My words' English -> Japanese cards due on `today` (a word whose reading card was reviewed or is due today waits,
 * so the two directions are never asked the same day), oldest due first: the share cap takes them in that order, so
 * the lists (`in_list`, which lead in the queue) never starve the others.
 */
function productionDueRows(today: string, lists: PriorityListIds): Promise<CardRow[]> {
  return getDatabase().getAllAsync<CardRow>(
    `SELECT 'word' AS kind, c.ref_id, w.word AS label, w.reading, w.conjugation, w.furigana, w.senses, ${MEMORY_COLUMNS},
            ${inPriorityWordSql('c.ref_id', lists)} AS in_list
       FROM srs_cards c
       JOIN words w ON w.id = c.ref_id
      WHERE c.kind = 'wordprod' AND c.due_date <= ?
        AND NOT EXISTS (SELECT 1 FROM srs_cards r
                         WHERE r.kind = 'word' AND r.ref_id = c.ref_id
                           AND (${inLocalDay('r.last_reviewed_at', today)} OR r.due_date <= ?))
        AND ${scheduledCardSql('c')}
      ORDER BY c.due_date, c.id`,
    today,
    today,
  );
}

/**
 * My words ready for their first English -> Japanese card: the reading card is stable (PRODUCTION_GATE_DAYS), the word
 * is not marked known, and the reading card was not reviewed and is not due today. The priority lists' words first,
 * then in the order the reading cards were made.
 */
function productionNewRows(today: string, limit: number, lists: PriorityListIds): Promise<CardRow[]> {
  return getDatabase().getAllAsync<CardRow>(
    `SELECT 'word' AS kind, r.ref_id, w.word AS label, w.reading, w.conjugation, w.furigana, w.senses,
            ${inPriorityWordSql('r.ref_id', lists)} AS in_list
       FROM srs_cards r
       JOIN words w ON w.id = r.ref_id
      WHERE r.kind = 'word' AND r.stability >= ?
        AND NOT EXISTS (SELECT 1 FROM srs_cards p WHERE p.kind = 'wordprod' AND p.ref_id = r.ref_id)
        AND NOT ${inLocalDay('r.last_reviewed_at', today)} AND r.due_date > ?
        AND ${notKnownSql('r.ref_id')}
        AND ${inMyWordsSql('r.ref_id')}
      ORDER BY in_list DESC, r.created_at, r.id
      LIMIT ?`,
    PRODUCTION_GATE_DAYS,
    today,
    limit,
  );
}

/** Real English -> Japanese reviews made on `today`, which the share cap counts. */
async function countProductionReviewedToday(today: string): Promise<number> {
  const row = await getDatabase().getFirstAsync<{ count: number }>(
    `SELECT COUNT(DISTINCT word_id) AS count FROM review_log
      WHERE mode = 'produce' AND practice = 0 AND ${inLocalDay('reviewed_at', today)}`,
  );
  return row?.count ?? 0;
}

/** `listed`: the plan's words that are in the priority lists. */
type ProductionPlan = { due: Flashcard[]; fresh: Flashcard[]; waiting: number; listed: number[] };

/**
 * What one Today / Review computation shares (docs/db-performance.md D2): the day's settings and scheduling, the due
 * rows of both decks, the day's counts and the English -> Japanese plans, each worked out once however many helpers
 * ask. Made per call (`flashcardDay`) and passed down, never kept: Onigi Reader's pages share one database that a sync
 * can change under any of them. Everything is lazy, so a count nobody asks for never runs.
 */
export interface FlashcardDay {
  readonly today: string;
  readonly settings: FlashcardSettings;
  /** How word and kanji cards are scheduled (the FSRS parameters read once). */
  scheduling(): Promise<SchedulerOptions>;
  /** The `priorityLists` setting as this device's list ids (a statement only when lists are picked by name). */
  priorityListIds(): Promise<PriorityListIds>;
  /** The deck's cards due today, oldest due first. */
  dueRows(deck: FlashcardDeck): Promise<CardRow[]>;
  /** The deck's cards whose first review was today. */
  newToday(deck: FlashcardDeck): Promise<number>;
  /** Cards (not new today) rated today in a real review: reading cards only, or with English -> Japanese ones. */
  reviewedToday(modes: 'flashcard' | 'all'): Promise<number>;
  /** Words with a real English -> Japanese review today. */
  producedToday(): Promise<number>;
  /** The deck's English -> Japanese cards for today within the share. */
  productionPlan(deck: FlashcardDeck): Promise<ProductionPlan>;
}

function once<T>(compute: () => Promise<T>): () => Promise<T> {
  let value: Promise<T> | undefined;
  return () => (value ??= compute());
}

function memoByDeck<T>(compute: (deck: FlashcardDeck) => Promise<T>): (deck: FlashcardDeck) => Promise<T> {
  const values = new Map<FlashcardDeck, Promise<T>>();
  return (deck) => {
    let value = values.get(deck);
    if (!value) {
      value = compute(deck);
      values.set(deck, value);
    }
    return value;
  };
}

/**
 * The day's shared work for `now`'s local date. `parameters` are the optimized FSRS parameters when the caller has
 * read them already (null = the defaults); left out, they are read the first time scheduling is asked for.
 */
export function flashcardDay(
  settings: FlashcardSettings,
  now: Date = new Date(),
  parameters?: number[] | null,
): FlashcardDay {
  const today = localDateString(now);
  const reviewed = once(() => countReviewedByMode(today));
  const created = once(() => countNewByDeck(now));
  const priorityListIds = once(() => resolvePriorityLists(settings.priorityLists));
  const day: FlashcardDay = {
    today,
    settings,
    scheduling: once(async () =>
      schedulingOf(settings, parameters !== undefined ? parameters : await parametersFor('flashcards'), 'word'),
    ),
    priorityListIds,
    dueRows: memoByDeck(async (deck) => dueRowsOf(deck, today, await priorityListIds())),
    newToday: async (deck) => (await created())[deck],
    reviewedToday: async (modes) => {
      const counts = await reviewed();
      return modes === 'flashcard' ? counts.flashcard : counts.flashcard + counts.produce;
    },
    producedToday: once(() => countProductionReviewedToday(today)),
    productionPlan: memoByDeck((deck) => productionPlanOf(day, deck)),
  };
  return day;
}

/**
 * How many more English -> Japanese reviews today's share allows (Infinity without a cap): `productionShare` percent
 * of the day's reading reviews (due, plus those done), at least PRODUCTION_MIN_PER_DAY. Due plus done stays the same
 * while a session runs, so the cap does not move under the learner, and Today can compute it up front.
 */
async function productionRoom(day: FlashcardDay): Promise<number> {
  if (!(day.settings.productionShare > 0)) return Infinity;
  const [main, mine, done, produced] = await Promise.all([
    unratedDue(day, 'main'),
    unratedDue(day, 'mine'),
    day.reviewedToday('flashcard'),
    day.producedToday(),
  ]);
  const basis = main + mine + done;
  const allowed = Math.max(PRODUCTION_MIN_PER_DAY, Math.ceil((basis * day.settings.productionShare) / 100));
  return Math.max(0, allowed - produced);
}

/**
 * The deck's English -> Japanese cards for today within the share: those due, then words ready for a first one. Over
 * the cap they wait (`waiting`). They are My words' alone, so the Kanji queue (`main`) has none and the Words queue
 * has the whole share.
 */
async function productionPlanOf(day: FlashcardDay, deck: FlashcardDeck): Promise<ProductionPlan> {
  const { settings, today } = day;
  if (!settings.productionCards || deck === 'main') return { due: [], fresh: [], waiting: 0, listed: [] };
  const room = await productionRoom(day);
  const lists = await day.priorityListIds();
  const dueRows = await productionDueRows(today, lists);
  // One rated today (Again) is counted in `producedToday` already: it stays and takes no room.
  const ratedToday = (row: CardRow) => ratedOn(row.last_reviewed_at, today);
  const unrated = dueRows.filter((row) => !ratedToday(row));
  const capped = new Set(unrated.slice(0, Math.min(room, unrated.length)));
  const due = dueRows.filter((row) => ratedToday(row) || capped.has(row));
  const left = room - capped.size;
  const fresh = left > 0 ? await productionNewRows(today, Number.isFinite(left) ? left : 1000, lists) : [];
  const card = (row: CardRow): Flashcard => ({ ...toFlashcard(row, false), produce: true });
  const listed = [...due, ...fresh].filter((row) => row.in_list).map((row) => row.ref_id);
  return { due: due.map(card), fresh: fresh.map(card), waiting: dueRows.length - due.length, listed };
}

/**
 * Cards (not new today) rated on `today` in a real review, both decks, by direction: reading cards (`flashcard`) and
 * English -> Japanese cards (`produce`). What the daily review limit counts, and the share cap's basis.
 */
async function countReviewedByMode(today: string): Promise<{ flashcard: number; produce: number }> {
  const rows = await getDatabase().getAllAsync<{ mode: string; count: number }>(
    `SELECT mode, COUNT(*) AS count FROM (
       SELECT DISTINCT r.kanji_id, r.word_id, r.mode FROM review_log r
        WHERE r.mode IN ('flashcard', 'produce') AND r.practice = 0
          AND ${inLocalDay('r.reviewed_at', today)}
          AND NOT EXISTS (SELECT 1 FROM srs_cards c
                           WHERE c.kind = CASE WHEN r.kanji_id IS NOT NULL THEN 'kanji' WHEN r.mode = 'produce' THEN 'wordprod' ELSE 'word' END
                             AND c.ref_id = COALESCE(r.kanji_id, r.word_id)
                             AND ${inLocalDay('c.created_at', today)}))
      GROUP BY mode`,
  );
  const count = (mode: string) => rows.find((r) => r.mode === mode)?.count ?? 0;
  return { flashcard: count('flashcard'), produce: count('produce') };
}

/** How many of the deck's due cards were not rated today (`ratedOn`): what the review limit and the share count. */
async function unratedDue(day: FlashcardDay, deck: FlashcardDeck): Promise<number> {
  return (await day.dueRows(deck)).filter((row) => !ratedOn(row.last_reviewed_at, day.today)).length;
}

/**
 * How many due cards of the deck not rated today fit in today's review limit (Infinity without one). The limit is for
 * both decks together, the main deck first, so the two queues never add up to more. A card rated today takes no room
 * (`ratedOn`), and `getFlashcardQueue` always keeps it.
 */
async function reviewRoom(day: FlashcardDay, deck: FlashcardDeck): Promise<number> {
  if (!(day.settings.maxReviewsPerDay > 0)) return Infinity;
  const room = Math.max(0, day.settings.maxReviewsPerDay - (await day.reviewedToday('all')));
  // The Kanji queue has no English -> Japanese cards, so its due cards are all it takes.
  if (deck === 'main') return room;
  return Math.max(0, room - (await unratedDue(day, 'main')));
}

/** SQL: when the kanji of a writing_progress row (alias `wp`, kanji `k`) was started: its first writing review
 * since it was last sent back to New, or when it was put in a box by hand. */
const STARTED_AT_SQL = `COALESCE((SELECT MIN(r.reviewed_at) FROM review_log r
                                   WHERE r.mode = 'writing' AND r.kanji_id = k.id AND r.reviewed_at > ${writingResetAtSql('k.id')}),
                                 wp.updated_at)`;

/**
 * Today's flashcards of a deck: due cards (those of the learner's lists first, then the weakest; with a daily review
 * limit the limit takes the weakest and the lists lead among those, so the lists never starve the other cards; the
 * rest wait), then new ones within the deck's daily allowance (fewer under a backlog, `newUnderBacklog`), the lists'
 * first too. Main (the Kanji queue): started kanji in the order they were started, never a word. Mine (the Words
 * queue): My words in the order they were added, leaving out a word the learner marked known (marked not known again,
 * it is back in line).
 */
export async function getFlashcardQueue(
  settings: FlashcardSettings,
  now: Date = new Date(),
  deck: FlashcardDeck = 'main',
  day: FlashcardDay = flashcardDay(settings, now),
): Promise<FlashcardQueue> {
  const today = day.today;
  const dueRows = await day.dueRows(deck);

  const newToday = await day.newToday(deck);
  let allowance = Math.max(0, newPerDay(settings, deck) - newToday);
  if (settings.newWhenBacklog) allowance = newUnderBacklog(allowance, dueRows.length, newPerDay(settings, deck));
  const fresh = allowance > 0 ? await newCards(deck, today, allowance, await day.priorityListIds()) : [];

  const [scheduling, production] = await Promise.all([day.scheduling(), day.productionPlan(deck)]);
  const weakest = weakestFirst([...dueRows.map((row) => toFlashcard(row, false)), ...production.due], now, scheduling);
  // A review limit takes the weakest, then English -> Japanese cards new today; a card rated today takes no room and
  // always stays (`ratedOn`). Without a limit every card is taken.
  let room = await reviewRoom(day, deck);
  const fits = (card: Flashcard) => {
    if (ratedOn(card.memory?.lastReview, today)) return true;
    if (room <= 0) return false;
    room -= 1;
    return true;
  };
  const taken = weakest.filter(fits);
  const takenFresh = production.fresh.filter(fits);
  // Among those, the learner's lists first (a reading card's own, an English -> Japanese card's word's).
  const listed = new Set(dueRows.filter((row) => row.in_list).map((row) => `${row.kind}:${row.ref_id}`));
  for (const id of production.listed) listed.add(`word:${id}`);
  const due = [...listsFirst(taken, listed), ...listsFirst(takenFresh, listed)];
  return { due, fresh, newToday, waiting: weakest.length + production.fresh.length - due.length + production.waiting };
}

/**
 * Up to `limit` cards the deck would make next, the priority lists' first: My words without a card (and not marked
 * known) in the order they were added; started kanji without a card (and not written today) in the order they were
 * started. The new part of `getFlashcardQueue`, and all of `getExtraNewFlashcards`.
 */
async function newCards(deck: FlashcardDeck, today: string, limit: number, lists: PriorityListIds): Promise<Flashcard[]> {
  const db = getDatabase();
  if (deck === 'mine') {
    const words = await db.getAllAsync<CardRow>(
      `SELECT 'word' AS kind, w.id AS ref_id, w.word AS label, w.reading, w.conjugation, w.furigana, w.senses
         FROM my_words m
         JOIN words w ON w.id = m.word_id
        WHERE NOT EXISTS (SELECT 1 FROM srs_cards c WHERE c.kind = 'word' AND c.ref_id = w.id)
          AND ${notKnownSql('w.id')}
        ORDER BY ${inPriorityWordSql('w.id', lists)} DESC, m.added_at, m.word_id
        LIMIT ?`,
      limit,
    );
    return words.map((row) => toFlashcard(row, true));
  }
  const kanji = await db.getAllAsync<{ ref_id: number; label: string }>(
    `SELECT k.id AS ref_id, k.literal AS label
       FROM writing_progress wp
       JOIN kanji k ON k.id = wp.kanji_id
      WHERE NOT EXISTS (SELECT 1 FROM srs_cards c WHERE c.kind = 'kanji' AND c.ref_id = k.id)
        AND ${notWrittenToday('k.id', today)}
      ORDER BY ${inPriorityKanjiSql('k.id', lists)} DESC, ${STARTED_AT_SQL}, k.id
      LIMIT ?`,
    limit,
  );
  return kanji.map((row) => toFlashcard({ ...row, kind: 'kanji' }, true));
}

/**
 * Up to `count` new cards of the deck beyond today's limit ("Learn more new cards"), in the usual order: the next new
 * cards `getFlashcardQueue` would give, with no daily allowance or backlog holding them back (asked for on purpose).
 * Selects only those, never the due cards or the English -> Japanese plan. `day` shares the priority lists with a
 * queue built for the same moment.
 */
export async function getExtraNewFlashcards(
  settings: FlashcardSettings,
  count: number,
  now: Date = new Date(),
  deck: FlashcardDeck = 'main',
  day: FlashcardDay = flashcardDay(settings, now),
): Promise<Flashcard[]> {
  if (!(count > 0)) return [];
  return newCards(deck, day.today, count, await day.priorityListIds());
}

/** Which cards a practice queue takes, and in what order (docs/practice.md 3.1). */
export interface PracticeQueueOptions {
  /**
   * Only the source's cards, in place of the deck: started kanji = the kanji cards, My words = its word cards, lists =
   * the lists' word cards (scheduled, as every list word is in My words) and the kanji cards of the lists' kanji.
   */
  scope?: PracticeSource;
  /**
   * The weakest memory first (lowest stability, none = 0), instead of the soonest due. Left out: the weakest for a
   * deck (the review's Practice more), the soonest due for a scope.
   */
  weakest?: boolean;
  /**
   * The cards of these lists before the rest. Left out: the `priorityLists` setting for a deck (the review's Practice
   * more, on the phone and in Onigi Reader alike), none for a scope (the Practice sheet's source is the choice).
   */
  listsFirst?: PriorityLists;
}

/** SQL condition: the reading card (alias `c`) is in the practice source. */
function inPracticeScope(scope: PracticeSource): string {
  switch (scope.kind) {
    case 'mine':
      return inDeck('mine');
    case 'lists':
      return `((c.kind = 'word' AND ${inMyWordsSql('c.ref_id')} AND ${sourceWordsSql(scope, 'c.ref_id')})
               OR (c.kind = 'kanji' AND ${sourceKanjiSql(scope, 'c.ref_id')}))`;
    default:
      return `(c.kind = 'kanji' AND ${sourceKanjiSql(scope, 'c.ref_id')})`;
  }
}

/** What a reading-card practice round takes from: the joins and condition (on `c`, `k`, `w`) and their parameters. */
function flashcardPracticeFrom(exclude: string[], today: string, deck: FlashcardDeck, scope?: PracticeSource) {
  return {
    sql: `FROM srs_cards c
       LEFT JOIN kanji k ON c.kind = 'kanji' AND k.id = c.ref_id
       LEFT JOIN words w ON c.kind = 'word' AND w.id = c.ref_id
      WHERE c.due_date > ? AND COALESCE(k.literal, w.word) IS NOT NULL
        AND c.kind || ':' || c.ref_id NOT IN (SELECT value FROM json_each(?))
        AND ${notReviewedToday('c', today)}
        AND ${notHeldBySibling(today)}
        AND ${scope ? inPracticeScope(scope) : inDeck(deck)}`,
    params: [today, JSON.stringify(exclude)],
  };
}

/**
 * Extra practice once today's cards are done: cards not due yet, not rated today and not held back by a sibling
 * (`notHeldBySibling`: a kanji written today, a word asked English -> Japanese today). For a deck (the review's Practice
 * more) the learner's lists first, then the weakest; for `options.scope` (a practice source's cards instead of the
 * deck's) the soonest due first; `options` can say otherwise. Cards in `exclude` ("kind:refId", already practised this
 * session) are skipped, so each round brings new ones.
 */
export async function getFlashcardPracticeQueue(
  exclude: string[],
  limit: number = PRACTICE_ROUND,
  now: Date = new Date(),
  deck: FlashcardDeck = 'main',
  options: PracticeQueueOptions = {},
): Promise<Flashcard[]> {
  const today = localDateString(now);
  const weakest = options.weakest ?? !options.scope;
  const lists = options.listsFirst
    ? await resolvePriorityLists(options.listsFirst)
    : options.scope
      ? []
      : await getPriorityListIds();
  const listOrder = lists !== 'all' && lists.length === 0 ? '' : `${cardInListSql(lists)} DESC, `;
  const from = flashcardPracticeFrom(exclude, today, deck, options.scope);
  const rows = await getDatabase().getAllAsync<CardRow>(
    `SELECT c.kind, c.ref_id, COALESCE(k.literal, w.word) AS label, w.reading, w.conjugation, w.furigana, w.senses, ${MEMORY_COLUMNS},
              ${CARD_SAVED_LINE}
       ${from.sql}
      ORDER BY ${listOrder}${weakest ? 'COALESCE(c.stability, 0), ' : ''}c.due_date, c.id
      LIMIT ?`,
    ...from.params,
    limit,
  );
  return rows.map((row) => toFlashcard(row, false));
}

/** How many cards a deck's Practise more (`getFlashcardPracticeQueue`) has to give, `exclude` left out. */
export async function countFlashcardPractice(
  deck: FlashcardDeck = 'main',
  exclude: string[] = [],
  now: Date = new Date(),
): Promise<number> {
  const from = flashcardPracticeFrom(exclude, localDateString(now), deck);
  const row = await getDatabase().getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n ${from.sql}`, ...from.params);
  return row?.n ?? 0;
}

/**
 * Extra English -> Japanese practice: My words' existing production cards (the only ones scheduled), the weakest memory first. A real review
 * logged as practice (it never counts toward the share or the review limit). Left out: cards in exclude
 * ("word:id:produce", practised this session), today's own production cards (they belong to the real queue; one
 * waiting behind the share cap stays here), and a word whose reading card was reviewed or is due today, so the two
 * directions never meet on one day. Nothing when English -> Japanese cards are off. `options.scope` takes a practice
 * source's cards: none for started kanji, My words' for My words, the lists' words' for lists.
 */
export async function getProductionPracticeQueue(
  exclude: string[],
  limit: number = PRACTICE_ROUND,
  now: Date = new Date(),
  deck: FlashcardDeck | 'all' = 'all',
  options: Pick<PracticeQueueOptions, 'scope'> = {},
): Promise<Flashcard[]> {
  const { scope } = options;
  // Production cards are My words' alone: started kanji and the Kanji queue have none. A scope takes the place of the
  // deck (a source's production cards are among My words').
  if (scope?.kind === 'started' || (!scope && deck === 'main')) return [];
  const settings = await getFlashcardSettings();
  if (!settings.productionCards) return [];
  const today = localDateString(now);
  const inPlan = (await flashcardDay(settings, now).productionPlan('mine')).due.map((card) => card.refId);
  const rows = await getDatabase().getAllAsync<CardRow>(
    `SELECT 'word' AS kind, c.ref_id, w.word AS label, w.reading, w.conjugation, w.furigana, w.senses, ${MEMORY_COLUMNS}
       FROM srs_cards c
       JOIN words w ON w.id = c.ref_id
      WHERE c.kind = 'wordprod'
        AND 'word:' || c.ref_id || ':produce' NOT IN (SELECT value FROM json_each(?))
        AND c.ref_id NOT IN (SELECT value FROM json_each(?))
        AND NOT EXISTS (SELECT 1 FROM srs_cards r
                         WHERE r.kind = 'word' AND r.ref_id = c.ref_id
                           AND (${inLocalDay('r.last_reviewed_at', today)} OR r.due_date <= ?))
        AND ${notReviewedToday('c', today)}
        AND ${inMyWordsSql('c.ref_id')} AND (c.due_date > ? OR ${notKnownSql('c.ref_id')})
        AND ${scope ? sourceWordsSql(scope, 'c.ref_id') : '1'}
      ORDER BY COALESCE(c.stability, 0), c.due_date, c.ref_id
      LIMIT ?`,
    JSON.stringify(exclude),
    JSON.stringify(inPlan),
    today,
    today,
    limit,
  );
  return rows.map((row) => ({ ...toFlashcard(row, false), produce: true }));
}

/**
 * The cards that keep slipping (forgotten SLIP_LAPSES times or more) that can be asked now, most forgotten first: one
 * due today is rated as usual, the others are practice. Left out: one rated today and not due (practice would teach
 * nothing), one held back by a sibling (`notHeldBySibling`), and, under a daily review limit, a due one the Kanji and
 * Words queues hold back for tomorrow (rating it here would go past the limit). Without `limit`, all of them.
 */
async function slippingCards(now: Date, limit?: number, shared?: TodayQueues): Promise<Flashcard[]> {
  const today = localDateString(now);
  const rows = await getDatabase().getAllAsync<CardRow & { due: number }>(
    `SELECT c.kind, c.ref_id, COALESCE(k.literal, w.word) AS label, w.reading, w.conjugation, w.furigana, w.senses, ${MEMORY_COLUMNS},
            ${CARD_SAVED_LINE}, c.due_date <= ? AS due
       FROM srs_cards c
       LEFT JOIN kanji k ON c.kind = 'kanji' AND k.id = c.ref_id
       LEFT JOIN words w ON c.kind = 'word' AND w.id = c.ref_id
      WHERE c.kind != 'wordprod' AND c.lapses >= ? AND COALESCE(k.literal, w.word) IS NOT NULL AND ${scheduledCardSql('c')}
        AND (c.due_date <= ? OR ${notReviewedToday('c', today)})
        AND ${notHeldBySibling(today)}
      ORDER BY c.lapses DESC, c.due_date, c.id`,
    today,
    SLIP_LAPSES,
    today,
  );
  let held: ReadonlySet<string> | null = null;
  if (rows.some((row) => row.due)) {
    const settings = shared?.settings ?? (await getFlashcardSettings());
    if (settings.maxReviewsPerDay > 0) {
      // What the queues serve today (the limit's share of each deck); a due card past it waits there too.
      const day = flashcardDay(settings, now);
      const queues = shared
        ? await shared.queues()
        : await Promise.all((['main', 'mine'] as const).map((deck) => getFlashcardQueue(settings, now, deck, day)));
      const served = new Set(queues.flatMap((q) => q.due.filter((c) => !c.produce).map((c) => `${c.kind}:${c.refId}`)));
      held = new Set(rows.filter((row) => row.due && !served.has(`${row.kind}:${row.ref_id}`)).map((row) => `${row.kind}:${row.ref_id}`));
    }
  }
  const cards = rows
    .filter((row) => !held?.has(`${row.kind}:${row.ref_id}`))
    .map((row) => ({ ...toFlashcard(row, false), ...(row.due ? {} : { practice: true }) }));
  return limit === undefined ? cards : cards.slice(0, limit);
}

/** The cards that keep slipping, to review now (`slippingCards`), at most `limit`. */
export async function getSlippingCards(now: Date = new Date(), limit = PRACTICE_ROUND * 2): Promise<Flashcard[]> {
  return slippingCards(now, limit);
}

/** Today's Kanji and Words queues when the caller has built them (the Review tab): what the review limit serves. */
export interface TodayQueues {
  settings: FlashcardSettings;
  /** Both decks' queues for the same moment, built with `settings`. */
  queues: () => Promise<readonly FlashcardQueue[]>;
}

/**
 * How many cards keep slipping and can be asked now: the ones `getSlippingCards` serves, so the row never opens to
 * nothing. `shared`: the day's queues already built (read only under a review limit, when a due card may wait).
 */
export async function countSlippingCards(now: Date = new Date(), shared?: TodayQueues): Promise<number> {
  return (await slippingCards(now, undefined, shared)).length;
}

const MIX_KEY = 'mix';

/**
 * The mixed review's settings, with its lists as this device's ids. They are stored by name (`verbList`,
 * `adjectiveList`, `extraLists[].list`: ids differ between devices and change on a restore); an older setting's ids
 * (`verbListId`, `adjectiveListId`, `listId`, `extraLists[].listId`) still read while their lists are there. A list
 * that is gone reads as none.
 */
export async function getMixSettings(): Promise<MixSettings> {
  const stored = await readSettingObject(MIX_KEY);
  // One list for both, in the first version of this setting.
  const verbRef = listRefSetting(stored.verbList ?? stored.verbListId ?? stored.listId);
  const adjectiveRef = listRefSetting(stored.adjectiveList ?? stored.adjectiveListId ?? stored.listId);
  const extraRefs = Array.isArray(stored.extraLists) ? (stored.extraLists as { list?: unknown; listId?: unknown; count?: unknown }[]) : [];
  const needsLists = verbRef !== null || adjectiveRef !== null || extraRefs.length > 0;
  const lists = needsLists ? await getNamedLists() : [];
  const idOf = (ref: ListRef | null) => findListByRef(lists, ref)?.id ?? null;
  const extraLists: MixExtraList[] = [];
  for (const item of extraRefs) {
    const listId = idOf(listRefSetting(item?.list ?? item?.listId));
    if (listId === null || extraLists.some((e) => e.listId === listId) || extraLists.length >= MIX_EXTRA_LISTS_MAX) continue;
    extraLists.push({ listId, count: intSetting(item.count, 0, MIX_KIND_MAX, DEFAULT_MIX_SETTINGS.verbs) });
  }
  return {
    kanji: intSetting(stored.kanji, 0, MIX_KIND_MAX, DEFAULT_MIX_SETTINGS.kanji),
    verbs: intSetting(stored.verbs, 0, MIX_KIND_MAX, DEFAULT_MIX_SETTINGS.verbs),
    adjectives: intSetting(stored.adjectives, 0, MIX_KIND_MAX, DEFAULT_MIX_SETTINGS.adjectives),
    verbListId: idOf(verbRef),
    adjectiveListId: idOf(adjectiveRef),
    extraLists,
  };
}

function listRefSetting(value: unknown): ListRef | null {
  return isListRef(value) ? value : null;
}

/** Saves the mixed review's settings with its lists by name (see `getMixSettings`). */
export async function updateMixSettings(changes: Partial<MixSettings>): Promise<MixSettings> {
  const next: MixSettings = { ...(await getMixSettings()), ...changes };
  const lists = await getNamedLists();
  const nameOf = (id: number | null) => (id === null ? null : (lists.find((list) => list.id === id)?.name ?? null));
  await writeSettingObject(MIX_KEY, {
    kanji: next.kanji,
    verbs: next.verbs,
    adjectives: next.adjectives,
    verbList: nameOf(next.verbListId),
    adjectiveList: nameOf(next.adjectiveListId),
    extraLists: next.extraLists.flatMap((extra) => {
      const list = nameOf(extra.listId);
      return list === null ? [] : [{ list, count: extra.count }];
    }),
  });
  return next;
}

/** JMdict conjugation classes counted as verbs (incl. nouns + する) and as adjectives in a mixed review. */
const MIX_WORD_CLASSES = {
  verbs: "w.conjugation LIKE 'v%'",
  adjectives: "w.conjugation IN ('adj-i', 'adj-ix', 'adj-na', 'adj-no')",
} as const;

type MixRow = CardRow & { tier: number };

/**
 * Card order for a mixed review: due today (0), then never reviewed (1), then not due yet (2, practice).
 * `LEFT JOIN srs_cards c` must be in the query.
 */
const MIX_TIER_SQL = 'CASE WHEN c.id IS NULL THEN 1 WHEN c.due_date <= ? THEN 0 ELSE 2 END';

/** SQL (one `?`: today): not a practice card (tier 2) rated earlier today, as in the other practice queues. */
const mixNotPractisedToday = (today: string) => `(c.id IS NULL OR c.due_date <= ? OR ${notReviewedToday('c', today)})`;


function toMixCard(row: MixRow): Flashcard {
  return { ...toFlashcard(row, row.tier === 1), practice: row.tier === 2 };
}

/**
 * The cards of a mixed review, by kind: up to `kanji` started kanji (not those whose writing was reviewed today,
 * as in the main queue) and up to `verbs` / `adjectives` words from their chosen lists (only those in My words, as
 * a word outside it is never scheduled: one taken out of My words stays in its lists), each filled with cards
 * due today first, then never-reviewed ones (rated normally even past the daily new-card limit, since the learner
 * chose them; they still count as the deck's new cards today), then cards not due yet as practice.
 */
export async function getMixedFlashcards(
  mix: MixSettings,
  now: Date = new Date(),
): Promise<MixedCards> {
  const db = getDatabase();
  const today = localDateString(now);
  const kanji =
    mix.kanji > 0
      ? await db.getAllAsync<MixRow>(
          `SELECT 'kanji' AS kind, k.id AS ref_id, k.literal AS label, ${MEMORY_COLUMNS}, ${MIX_TIER_SQL} AS tier
             FROM writing_progress wp
             JOIN kanji k ON k.id = wp.kanji_id
             LEFT JOIN srs_cards c ON c.kind = 'kanji' AND c.ref_id = k.id
            WHERE ${notWrittenToday('k.id', today)} AND ${mixNotPractisedToday(today)}
            ORDER BY tier, c.due_date, wp.updated_at, k.id
            LIMIT ?`,
          today,
          today,
          mix.kanji,
        )
      : [];
  /** Words of a list (of one class, or all), leaving out the `taken` ones, so a word in two lists is asked once. */
  const words = async (kind: keyof typeof MIX_WORD_CLASSES | 'all', listId: number | null, limit: number, taken: number[] = []) =>
    listId === null || limit === 0
      ? []
      : db.getAllAsync<MixRow>(
          `SELECT 'word' AS kind, w.id AS ref_id, w.word AS label, w.reading, w.conjugation, w.furigana, w.senses, ${MEMORY_COLUMNS}, ${MIX_TIER_SQL} AS tier,
                  ${hasSavedLineSql('w.id')} AS has_saved_line
             FROM word_list_items i
             JOIN words w ON w.id = i.word_id
             LEFT JOIN srs_cards c ON c.kind = 'word' AND c.ref_id = w.id
            WHERE i.list_id = ? AND ${kind === 'all' ? '1' : MIX_WORD_CLASSES[kind]}
              AND ${inMyWordsSql('w.id')} AND (c.due_date > ? OR ${notKnownSql('w.id')})
              AND w.id NOT IN (SELECT value FROM json_each(?))
              AND ${mixNotPractisedToday(today)}
            ORDER BY tier, c.due_date, i.added_at, w.id
            LIMIT ?`,
          today,
          listId,
          today,
          JSON.stringify(taken),
          today,
          limit,
        );
  const [verbs, adjectives] = await Promise.all([
    words('verbs', mix.verbListId, mix.verbs),
    words('adjectives', mix.adjectiveListId, mix.adjectives),
  ]);
  const taken = [...verbs, ...adjectives].map((row) => row.ref_id);
  const extras: MixRow[][] = [];
  for (const extra of mix.extraLists) {
    const rows = await words('all', extra.listId, extra.count, taken);
    taken.push(...rows.map((row) => row.ref_id));
    extras.push(rows);
  }
  return {
    kanji: kanji.map(toMixCard),
    verbs: verbs.map(toMixCard),
    adjectives: adjectives.map(toMixCard),
    extras: extras.map((rows) => rows.map(toMixCard)),
  };
}

/**
 * Grades a practice card (Fine / Forgot). It is a real review, logged as practice: FSRS credits an
 * early pass only a little (so practice can't skip far ahead) and a miss is a real lapse, due again today.
 */
export async function recordFlashcardPractice(
  kind: CardKind,
  refId: number,
  remembered: boolean,
  now: Date = new Date(),
  produce = false,
): Promise<FlashcardReviewResult> {
  return recordFlashcardReview(kind, refId, remembered ? 'good' : 'again', { now, practice: true, produce });
}

/** Applies a rating with FSRS, saves the card and logs the review. */
export async function recordFlashcardReview(
  kind: CardKind,
  refId: number,
  rating: Rating,
  options: { durationMs?: number | null; now?: Date; practice?: boolean; produce?: boolean; style?: CardStyle } = {},
): Promise<FlashcardReviewResult> {
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  const stored = storedKind(kind, options.produce);
  const scheduling = { ...(await flashcardScheduling(stored)), seed: flashcardSeed(stored, refId) };
  let result: FlashcardReviewResult | null = null;
  await runInTransactionAsync(getDatabase(), async (txn) => {
    const table = kind === 'kanji' ? 'kanji' : 'words';
    const exists = await txn.getFirstAsync<{ id: number }>(`SELECT id FROM ${table} WHERE id = ?`, refId);
    if (!exists) throw new Error(`No ${kind} with id ${refId}`);

    const row = await txn.getFirstAsync<CardRow>(
      `SELECT c.kind, c.ref_id, '' AS label, ${MEMORY_COLUMNS} FROM srs_cards c WHERE c.kind = ? AND c.ref_id = ?`,
      stored,
      refId,
    );
    const next = scheduleReview(row ? memoryOf(row) : null, rating, now, scheduling);
    const before = await txn.getFirstAsync<NonNullable<FlashcardUndo['before']>>(
      `SELECT ${UNDO_COLUMNS.join(', ')} FROM srs_cards WHERE kind = ? AND ref_id = ?`,
      stored,
      refId,
    );
    await txn.runAsync(
      `INSERT INTO srs_cards
         (kind, ref_id, repetition, interval, stability, difficulty, state, due_date, lapses, created_at, last_reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (kind, ref_id) DO UPDATE SET
         repetition = excluded.repetition,
         interval = excluded.interval,
         stability = excluded.stability,
         difficulty = excluded.difficulty,
         state = excluded.state,
         due_date = excluded.due_date,
         lapses = excluded.lapses,
         last_reviewed_at = excluded.last_reviewed_at`,
      stored,
      refId,
      next.memory.reps,
      next.interval,
      next.memory.stability,
      next.memory.difficulty,
      next.memory.state,
      next.dueDate,
      next.memory.lapses,
      nowIso,
      // A repeat the same day keeps the memory, its last review included (as a replay of the log gives it).
      next.memory.lastReview,
    );
    const log = await txn.runAsync(
      `INSERT INTO review_log (kanji_id, word_id, mode, grade, reviewed_at, duration_ms, practice, style)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      kind === 'kanji' ? refId : null,
      kind === 'word' ? refId : null,
      options.produce && kind === 'word' ? 'produce' : 'flashcard',
      RATING_QUALITY[rating],
      nowIso,
      options.durationMs ?? null,
      options.practice ? 1 : 0,
      options.style ?? null,
    );
    result = {
      interval: next.interval,
      dueDate: next.dueDate,
      lapsed: next.lapsed,
      memory: next.memory,
      undo: { kind, ...(stored === 'wordprod' ? { produce: true } : {}), refId, logId: log.lastInsertRowId, before },
    };
  });
  if (!result) throw new Error('Review was not recorded.');
  return result;
}

/** What a review changes in a card's row, kept as it was so the review can be taken back. */
const UNDO_COLUMNS = [
  'repetition',
  'interval',
  'stability',
  'difficulty',
  'state',
  'due_date',
  'lapses',
  'last_reviewed_at',
] as const;

/**
 * Takes a review back (Onigi Reader's Undo): its review_log row is deleted and the card is as it was before, or
 * gone, with a tombstone, if that review made it. Only for the review just made: a later review of the same card
 * would be lost with it.
 */
export async function undoFlashcardReview(undo: FlashcardUndo): Promise<void> {
  await runInTransactionAsync(getDatabase(), async (txn) => {
    await txn.runAsync("DELETE FROM review_log WHERE id = ? AND mode IN ('flashcard', 'produce')", undo.logId);
    const { before } = undo;
    const stored = storedKind(undo.kind, undo.produce);
    if (!before) {
      await txn.runAsync('DELETE FROM srs_cards WHERE kind = ? AND ref_id = ?', stored, undo.refId);
      // Keyed as sync keys cards: a kanji by its literal (its id is its code point), a word by its id.
      const key = undo.kind === 'kanji' ? `kanji:${String.fromCodePoint(undo.refId)}` : `${stored}:${undo.refId}`;
      await recordDeletion(txn, 'card', key);
      return;
    }
    await txn.runAsync(
      `UPDATE srs_cards SET ${UNDO_COLUMNS.map((c) => `${c} = ?`).join(', ')} WHERE kind = ? AND ref_id = ?`,
      ...UNDO_COLUMNS.map((c) => before[c]),
      stored,
      undo.refId,
    );
  });
}

/** Reviewed cards due today or earlier (new cards not included). */
export async function getFlashcardDueCount(now: Date = new Date()): Promise<number> {
  const today = localDateString(now);
  const row = await getDatabase().getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM srs_cards c
      WHERE c.kind != 'wordprod' AND c.due_date <= ? AND ${scheduledCardSql('c')}
        AND (c.kind = 'word' OR ${notWrittenToday('c.ref_id', today)})`,
    today,
  );
  return row?.count ?? 0;
}

/** Cards coming due on each of the next `days` days (tomorrow onwards). */
export async function getFlashcardForecast(days = 7, now: Date = new Date()): Promise<ForecastDay[]> {
  const dates = Array.from({ length: days }, (_, i) => addLocalDays(now, i + 1));
  const rows = await getDatabase().getAllAsync<{ due_date: string; count: number }>(
    `SELECT c.due_date AS due_date, COUNT(*) AS count FROM srs_cards c
      WHERE c.kind != 'wordprod' AND ${scheduledCardSql('c')} AND c.due_date >= ? AND c.due_date <= ?
      GROUP BY c.due_date`,
    dates[0],
    dates[dates.length - 1],
  );
  return dates.map((date) => ({ date, count: rows.find((r) => r.due_date === date)?.count ?? 0 }));
}

/**
 * After a sync (services/sync.ts): every card's memory and due date from the merged review log, both
 * devices' reviews together (a word card only from its own first review, as in `rebuildFlashcardMemory`).
 * A kanji whose writing failed after the card's last review is due again by the next day, as when the
 * failure happens on this device.
 */
export async function replayFlashcardsAfterSync(): Promise<number> {
  const schedulings = await flashcardSchedulings();
  return runInTransactionAsync(getDatabase(), (txn) => replayCards(txn, schedulings, 'all'));
}

/** Which cards a replay looks at: every card, or the cards keyed `cardScopeKey(kind, refId)`. */
export type CardScope = 'all' | ReadonlySet<string>;

/** A card's key in a `CardScope`. */
export const cardScopeKey = (kind: StoredCardKind, refId: number): string => `${kind}:${refId}`;

/**
 * `replayFlashcardsAfterSync` inside a transaction the caller runs, for `scope`'s cards only: a sync that stores only
 * what changed (services/db/syncDiff.ts) replays the cards whose row or logged reviews it changed. Reads the settings
 * as the transaction has them.
 */
export async function replayFlashcardsIn(txn: Database, scope: CardScope): Promise<number> {
  if (scope !== 'all' && scope.size === 0) return 0;
  return replayCards(txn, await flashcardSchedulings(), scope);
}

type Schedulings = { reading: SchedulerOptions; production: SchedulerOptions };

async function replayCards(txn: Database, { reading: scheduling, production: productionScheduling }: Schedulings, scope: CardScope): Promise<number> {
  type ReplayCard = { id: number; kind: StoredCardKind; ref_id: number; created_at: string; repetition: number };
  const cards =
    scope === 'all'
      ? await txn.getAllAsync<ReplayCard>('SELECT id, kind, ref_id, created_at, repetition FROM srs_cards')
      : await txn.getAllAsync<ReplayCard>(
          "SELECT id, kind, ref_id, created_at, repetition FROM srs_cards WHERE kind || ':' || ref_id IN (SELECT value FROM json_each(?))",
          JSON.stringify([...scope]),
        );
  if (scope !== 'all' && cards.length === 0) return 0;
  const logged = scope === 'all' ? await loggedReviewsByCard(txn, cards) : await loggedReviewsOfCards(txn, cards);
  const failures = scope === 'all' || cards.some((c) => c.kind === 'kanji') ? await lastWritingFailures(txn) : new Map<number, string>();
  const written: BindValue[][] = [];
  for (const card of cards) {
    const reviews = logged.get(card.id) ?? [];
    // Fewer logged reviews than the card has had (an old backup without its history): replaying would
    // forget the rest, so its memory stays as it is.
    if (reviews.length < card.repetition) continue;
    const result = replayReviews(
      reviews.map((r) => ({ rating: ratingFromQuality(r.quality), reviewedAt: r.reviewedAt })),
      { ...(card.kind === 'wordprod' ? productionScheduling : scheduling), seed: flashcardSeed(card.kind, card.ref_id) },
    );
    if (!result) continue;
    let dueDate = result.dueDate;
    if (card.kind === 'kanji') {
      const failedAt = failures.get(card.ref_id);
      const tomorrow = failedAt && failedAt > result.memory.lastReview ? addLocalDays(new Date(failedAt), 1) : null;
      if (tomorrow && tomorrow < dueDate) dueDate = tomorrow;
    }
    written.push([
      card.id,
      result.memory.stability,
      result.memory.difficulty,
      result.memory.state,
      result.memory.reps,
      result.interval,
      result.memory.lapses,
      result.memory.lastReview,
      dueDate,
    ]);
  }
  await updateRowsInBulk(txn, 'srs_cards', 'id', REPLAYED_COLUMNS, written);
  return written.length;
}

/**
 * Gives cards their FSRS memory by replaying their logged flashcard reviews (practice included). Without
 * `recompute`: only cards that have none (from before FSRS, or restored from an older backup), and a card
 * due earlier than the replay says (a failed writing review brought it forward) keeps its earlier date.
 * With `recompute` (after loading optimized parameters): every card, keeping its due date. Run after opening
 * the database and after a restore; does nothing once every card has a memory.
 */
export async function rebuildFlashcardMemory({ recompute = false }: { recompute?: boolean } = {}): Promise<number> {
  const db = getDatabase();
  const cards = await cardsToRebuild(db, recompute);
  if (cards.length === 0) return 0;
  const schedulings = await flashcardSchedulings();
  await runInTransactionAsync(db, (txn) => rebuildCards(txn, cards, schedulings, recompute));
  return cards.length;
}

/** `rebuildFlashcardMemory()` (the cards without a memory) inside a transaction the caller runs (a sync's). */
export async function rebuildFlashcardMemoryIn(txn: Database): Promise<number> {
  const cards = await cardsToRebuild(txn, false);
  if (cards.length === 0) return 0;
  await rebuildCards(txn, cards, await flashcardSchedulings(), false);
  return cards.length;
}

interface CardToRebuild {
  id: number;
  kind: StoredCardKind;
  ref_id: number;
  due_date: string;
  interval: number;
  created_at: string;
  last_reviewed_at: string | null;
}

function cardsToRebuild(db: Pick<Database, 'getAllAsync'>, recompute: boolean): Promise<CardToRebuild[]> {
  return db.getAllAsync<CardToRebuild>(
    `SELECT id, kind, ref_id, due_date, interval, created_at, last_reviewed_at FROM srs_cards
      ${recompute ? '' : 'WHERE stability IS NULL'}`,
  );
}

async function rebuildCards(
  txn: Database,
  cards: readonly CardToRebuild[],
  { reading: scheduling, production: productionScheduling }: Schedulings,
  recompute: boolean,
): Promise<void> {
  // A word card only replays its own reviews: one taken out of My words loses its card but keeps its
  // log, so a card made again later starts afresh. (Word cards always stored their first review as
  // created_at; kanji cards from the first schema did not, and are never deleted.)
  const logged = await loggedReviewsByCard(txn, cards);
  const written: BindValue[][] = [];
  const estimated: BindValue[][] = [];
  for (const card of cards) {
    const reviews = logged.get(card.id) ?? [];
    const replayed = replayReviews(
      reviews.map((r) => ({ rating: ratingFromQuality(r.quality), reviewedAt: r.reviewedAt })),
      { ...(card.kind === 'wordprod' ? productionScheduling : scheduling), seed: flashcardSeed(card.kind, card.ref_id) },
    );
    if (!replayed) {
      if (recompute) continue;
      // No logged reviews (very old data): estimate from its last interval, which SM-2 aimed at about the
      // same recall as FSRS's stability; average difficulty; its due date stays.
      estimated.push([card.id, Math.max(1, card.interval), 5, 2, card.last_reviewed_at ?? card.created_at]);
      continue;
    }
    const dueDate = recompute || card.due_date < replayed.dueDate ? card.due_date : replayed.dueDate;
    written.push([
      card.id,
      replayed.memory.stability,
      replayed.memory.difficulty,
      replayed.memory.state,
      replayed.memory.reps,
      replayed.interval,
      replayed.memory.lapses,
      replayed.memory.lastReview,
      dueDate,
    ]);
  }
  await updateRowsInBulk(txn, 'srs_cards', 'id', REPLAYED_COLUMNS, written);
  await updateRowsInBulk(txn, 'srs_cards', 'id', ['stability', 'difficulty', 'state', 'last_reviewed_at'], estimated);
  // A kept due date or an estimate is not what the log replays to: the next sync replays every card.
  if (written.length + estimated.length > 0) await markMemoriesToReplay(txn);
}
