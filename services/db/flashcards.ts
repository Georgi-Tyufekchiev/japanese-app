import { addLocalDays, localDateString, NEW_CARD, RATING_QUALITY, reviewSm2, type Rating } from '@/services/srs/sm2';
import {
  DEFAULT_FLASHCARD_SETTINGS,
  DEFAULT_MIX_SETTINGS,
  FLASHCARD_NEW_MAX,
  MIX_KIND_MAX,
  PRACTICE_ROUND,
  type CardKind,
  type Flashcard,
  type FlashcardQueue,
  type FlashcardReviewResult,
  type FlashcardSettings,
  type ForecastDay,
  type MixSettings,
} from '@/types/review';

import { getDatabase } from './database';
import { runInTransactionAsync } from './transaction';
import { boolSetting, intSetting, readSettingObject, writeSettingObject } from './settings';

/**
 * SM-2 flashcards (recognition: see the kanji or word, recall readings and meaning). Writing practice
 * is the separate Leitner system. A card row is created on its first review; until then, started kanji
 * and words made only of started kanji are "new" candidates, gated by a daily limit.
 */

const SETTINGS_KEY = 'flashcards';

export async function getFlashcardSettings(): Promise<FlashcardSettings> {
  const stored = await readSettingObject(SETTINGS_KEY);
  return {
    newPerDay: intSetting(stored.newPerDay, 0, FLASHCARD_NEW_MAX, DEFAULT_FLASHCARD_SETTINGS.newPerDay),
    includeWords: boolSetting(stored.includeWords, DEFAULT_FLASHCARD_SETTINGS.includeWords),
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
  repetition: number;
  interval: number;
  ease_factor: number;
}

function toFlashcard(row: CardRow, isNew: boolean): Flashcard {
  return {
    kind: row.kind,
    refId: row.ref_id,
    label: row.label,
    reading: row.reading ?? null,
    conjugation: row.conjugation ?? null,
    repetition: row.repetition,
    interval: row.interval,
    easeFactor: row.ease_factor,
    isNew,
  };
}

/** Cards whose first review was on `now`'s local day. */
async function countNewToday(now: Date): Promise<number> {
  const row = await getDatabase().getFirstAsync<{ count: number }>(
    "SELECT COUNT(*) AS count FROM srs_cards WHERE date(created_at, 'localtime') = ?",
    localDateString(now),
  );
  return row?.count ?? 0;
}

/**
 * Today's flashcards: due cards (oldest due first), then new ones within the daily allowance: kanji in
 * the order they were started, then the most common words whose kanji are all started.
 */
export async function getFlashcardQueue(
  settings: FlashcardSettings,
  now: Date = new Date(),
): Promise<FlashcardQueue> {
  const db = getDatabase();
  const today = localDateString(now);
  const dueRows = await db.getAllAsync<CardRow>(
    `SELECT c.kind, c.ref_id, COALESCE(k.literal, w.word) AS label, w.reading, w.conjugation,
            c.repetition, c.interval, c.ease_factor
       FROM srs_cards c
       LEFT JOIN kanji k ON c.kind = 'kanji' AND k.id = c.ref_id
       LEFT JOIN words w ON c.kind = 'word' AND w.id = c.ref_id
      WHERE c.due_date <= ? AND COALESCE(k.literal, w.word) IS NOT NULL
      ORDER BY c.due_date, c.id`,
    today,
  );

  const newToday = await countNewToday(now);
  let allowance = Math.max(0, settings.newPerDay - newToday);
  const fresh: Flashcard[] = [];
  const initial = { repetition: NEW_CARD.repetition, interval: NEW_CARD.interval, ease_factor: NEW_CARD.easeFactor };

  if (allowance > 0) {
    const kanji = await db.getAllAsync<{ ref_id: number; label: string }>(
      `SELECT k.id AS ref_id, k.literal AS label
         FROM writing_progress wp
         JOIN kanji k ON k.id = wp.kanji_id
        WHERE NOT EXISTS (SELECT 1 FROM srs_cards c WHERE c.kind = 'kanji' AND c.ref_id = k.id)
        ORDER BY wp.updated_at, k.id
        LIMIT ?`,
      allowance,
    );
    fresh.push(...kanji.map((row) => toFlashcard({ ...row, ...initial, kind: 'kanji' }, true)));
    allowance -= kanji.length;
  }

  if (allowance > 0 && settings.includeWords) {
    const words = await db.getAllAsync<{ ref_id: number; label: string }>(
      `SELECT w.id AS ref_id, w.word AS label, w.reading, w.conjugation
         FROM words w
        WHERE w.id IN (
                SELECT wk.word_id
                  FROM word_kanji wk
                  LEFT JOIN writing_progress wp ON wp.kanji_id = wk.kanji_id
                 GROUP BY wk.word_id
                HAVING COUNT(wp.kanji_id) = COUNT(*)
              )
          AND length(w.word) >= 2
          AND NOT EXISTS (SELECT 1 FROM srs_cards c WHERE c.kind = 'word' AND c.ref_id = w.id)
        ORDER BY w.rank, w.id
        LIMIT ?`,
      allowance,
    );
    fresh.push(...words.map((row) => toFlashcard({ ...row, ...initial, kind: 'word' }, true)));
  }

  return { due: dueRows.map((row) => toFlashcard(row, false)), fresh, newToday };
}

/** Up to `count` new cards beyond today's limit ("Learn more new cards"), in the usual order. */
export async function getExtraNewFlashcards(
  settings: FlashcardSettings,
  count: number,
  now: Date = new Date(),
): Promise<Flashcard[]> {
  const newToday = await countNewToday(now);
  return (await getFlashcardQueue({ ...settings, newPerDay: newToday + count }, now)).fresh;
}

/**
 * Extra practice once today's cards are done: cards not due yet, soonest due first. Cards in `exclude`
 * ("kind:refId", already practised this session) are skipped, so each round brings new ones.
 */
export async function getFlashcardPracticeQueue(
  exclude: string[],
  limit: number = PRACTICE_ROUND,
  now: Date = new Date(),
): Promise<Flashcard[]> {
  const rows = await getDatabase().getAllAsync<CardRow>(
    `SELECT c.kind, c.ref_id, COALESCE(k.literal, w.word) AS label, w.reading, w.conjugation,
            c.repetition, c.interval, c.ease_factor
       FROM srs_cards c
       LEFT JOIN kanji k ON c.kind = 'kanji' AND k.id = c.ref_id
       LEFT JOIN words w ON c.kind = 'word' AND w.id = c.ref_id
      WHERE c.due_date > ? AND COALESCE(k.literal, w.word) IS NOT NULL
        AND c.kind || ':' || c.ref_id NOT IN (SELECT value FROM json_each(?))
      ORDER BY c.due_date, c.id
      LIMIT ?`,
    localDateString(now),
    JSON.stringify(exclude),
    limit,
  );
  return rows.map((row) => toFlashcard(row, false));
}

const MIX_KEY = 'mix';

export async function getMixSettings(): Promise<MixSettings> {
  const stored = await readSettingObject(MIX_KEY);
  return {
    kanji: intSetting(stored.kanji, 0, MIX_KIND_MAX, DEFAULT_MIX_SETTINGS.kanji),
    verbs: intSetting(stored.verbs, 0, MIX_KIND_MAX, DEFAULT_MIX_SETTINGS.verbs),
    adjectives: intSetting(stored.adjectives, 0, MIX_KIND_MAX, DEFAULT_MIX_SETTINGS.adjectives),
    // One list for both, in the first version of this setting.
    verbListId: listIdSetting(stored.verbListId ?? stored.listId),
    adjectiveListId: listIdSetting(stored.adjectiveListId ?? stored.listId),
  };
}

function listIdSetting(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

export async function updateMixSettings(changes: Partial<MixSettings>): Promise<MixSettings> {
  const next: MixSettings = { ...(await getMixSettings()), ...changes };
  await writeSettingObject(MIX_KEY, next);
  return next;
}

/** JMdict conjugation classes counted as verbs (incl. nouns + する) and as adjectives in a mixed review. */
const MIX_WORD_CLASSES = {
  verbs: "w.conjugation LIKE 'v%'",
  adjectives: "w.conjugation IN ('adj-i', 'adj-ix', 'adj-na')",
} as const;

type MixRow = CardRow & { tier: number };

/**
 * Card order for a mixed review: due today (0), then never reviewed (1), then not due yet (2, practice).
 * `LEFT JOIN srs_cards c` must be in the query.
 */
const MIX_TIER_SQL = 'CASE WHEN c.id IS NULL THEN 1 WHEN c.due_date <= ? THEN 0 ELSE 2 END';
const MIX_STATE_SQL = `COALESCE(c.repetition, ?) AS repetition, COALESCE(c.interval, ?) AS interval,
       COALESCE(c.ease_factor, ?) AS ease_factor`;

function toMixCard(row: MixRow): Flashcard {
  return { ...toFlashcard(row, row.tier === 1), practice: row.tier === 2 };
}

/**
 * The cards of a mixed review, by kind: up to `kanji` started kanji and up to `verbs` / `adjectives` words
 * from their chosen lists, each filled with cards due today first, then never-reviewed ones (rated normally,
 * past the daily new-card limit: the learner chose them), then cards not due yet as practice.
 */
export async function getMixedFlashcards(
  mix: MixSettings,
  now: Date = new Date(),
): Promise<{ kanji: Flashcard[]; verbs: Flashcard[]; adjectives: Flashcard[] }> {
  const db = getDatabase();
  const today = localDateString(now);
  const initial = [NEW_CARD.repetition, NEW_CARD.interval, NEW_CARD.easeFactor];
  const kanji =
    mix.kanji > 0
      ? await db.getAllAsync<MixRow>(
          `SELECT 'kanji' AS kind, k.id AS ref_id, k.literal AS label, ${MIX_STATE_SQL}, ${MIX_TIER_SQL} AS tier
             FROM writing_progress wp
             JOIN kanji k ON k.id = wp.kanji_id
             LEFT JOIN srs_cards c ON c.kind = 'kanji' AND c.ref_id = k.id
            ORDER BY tier, c.due_date, wp.updated_at, k.id
            LIMIT ?`,
          ...initial,
          today,
          mix.kanji,
        )
      : [];
  const words = async (kind: keyof typeof MIX_WORD_CLASSES, listId: number | null, limit: number) =>
    listId === null || limit === 0
      ? []
      : db.getAllAsync<MixRow>(
          `SELECT 'word' AS kind, w.id AS ref_id, w.word AS label, w.reading, w.conjugation, ${MIX_STATE_SQL}, ${MIX_TIER_SQL} AS tier
             FROM word_list_items i
             JOIN words w ON w.id = i.word_id
             LEFT JOIN srs_cards c ON c.kind = 'word' AND c.ref_id = w.id
            WHERE i.list_id = ? AND ${MIX_WORD_CLASSES[kind]}
            ORDER BY tier, c.due_date, i.added_at, w.id
            LIMIT ?`,
          ...initial,
          today,
          listId,
          limit,
        );
  const [verbs, adjectives] = await Promise.all([
    words('verbs', mix.verbListId, mix.verbs),
    words('adjectives', mix.adjectiveListId, mix.adjectives),
  ]);
  return { kanji: kanji.map(toMixCard), verbs: verbs.map(toMixCard), adjectives: adjectives.map(toMixCard) };
}

/**
 * Grades a practice card. Not a review: nothing is logged and knowing it changes nothing, so practice
 * can't push cards further out; a miss makes the card due today.
 */
export async function recordFlashcardPractice(
  kind: CardKind,
  refId: number,
  remembered: boolean,
  now: Date = new Date(),
): Promise<void> {
  if (remembered) return;
  const today = localDateString(now);
  await getDatabase().runAsync(
    'UPDATE srs_cards SET due_date = ? WHERE kind = ? AND ref_id = ? AND due_date > ?',
    today,
    kind,
    refId,
    today,
  );
}

/** Applies a rating with SM-2, saves the card and logs the review. */
export async function recordFlashcardReview(
  kind: CardKind,
  refId: number,
  rating: Rating,
  options: { durationMs?: number | null; now?: Date } = {},
): Promise<FlashcardReviewResult> {
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  let result: FlashcardReviewResult | null = null;
  await runInTransactionAsync(getDatabase(), async (txn) => {
    const table = kind === 'kanji' ? 'kanji' : 'words';
    const exists = await txn.getFirstAsync<{ id: number }>(`SELECT id FROM ${table} WHERE id = ?`, refId);
    if (!exists) throw new Error(`No ${kind} with id ${refId}`);

    const row = await txn.getFirstAsync<{ repetition: number; interval: number; ease_factor: number }>(
      'SELECT repetition, interval, ease_factor FROM srs_cards WHERE kind = ? AND ref_id = ?',
      kind,
      refId,
    );
    const next = reviewSm2(
      row ? { repetition: row.repetition, interval: row.interval, easeFactor: row.ease_factor } : NEW_CARD,
      rating,
    );
    const dueDate = addLocalDays(now, next.interval);
    await txn.runAsync(
      `INSERT INTO srs_cards
         (kind, ref_id, repetition, interval, ease_factor, due_date, lapses, created_at, last_reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (kind, ref_id) DO UPDATE SET
         repetition = excluded.repetition,
         interval = excluded.interval,
         ease_factor = excluded.ease_factor,
         due_date = excluded.due_date,
         lapses = srs_cards.lapses + excluded.lapses,
         last_reviewed_at = excluded.last_reviewed_at`,
      kind,
      refId,
      next.repetition,
      next.interval,
      next.easeFactor,
      dueDate,
      next.lapsed ? 1 : 0,
      nowIso,
      nowIso,
    );
    await txn.runAsync(
      `INSERT INTO review_log (kanji_id, word_id, mode, grade, reviewed_at, duration_ms)
       VALUES (?, ?, 'flashcard', ?, ?, ?)`,
      kind === 'kanji' ? refId : null,
      kind === 'word' ? refId : null,
      RATING_QUALITY[rating],
      nowIso,
      options.durationMs ?? null,
    );
    result = { interval: next.interval, dueDate, lapsed: next.lapsed };
  });
  if (!result) throw new Error('Review was not recorded.');
  return result;
}

/** Reviewed cards due today or earlier (new cards not included). */
export async function getFlashcardDueCount(now: Date = new Date()): Promise<number> {
  const row = await getDatabase().getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM srs_cards WHERE due_date <= ?',
    localDateString(now),
  );
  return row?.count ?? 0;
}

/** Cards coming due on each of the next `days` days (tomorrow onwards). */
export async function getFlashcardForecast(days = 7, now: Date = new Date()): Promise<ForecastDay[]> {
  const dates = Array.from({ length: days }, (_, i) => addLocalDays(now, i + 1));
  const rows = await getDatabase().getAllAsync<{ due_date: string; count: number }>(
    `SELECT due_date, COUNT(*) AS count FROM srs_cards
      WHERE due_date >= ? AND due_date <= ?
      GROUP BY due_date`,
    dates[0],
    dates[dates.length - 1],
  );
  return dates.map((date) => ({ date, count: rows.find((r) => r.due_date === date)?.count ?? 0 }));
}
