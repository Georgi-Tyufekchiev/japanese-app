import type { PracticeItem, PracticeLogFormat } from '@/types/practice';
import {
  PRACTICE_COUNT_MAX,
  PRACTICE_FORMATS,
  type CardStyle,
  type DrillRequest,
  type DrillSettings,
  type PracticeFormat,
} from '@/types/review';
import { createRandom } from '@/utils/daily/seed';
import { buildSession, kanjiSubject, planQuotas, wordSubject, type SessionCandidate } from '@/utils/practiceSession';

import { getDatabase } from './connection';
import { getDrillSettings, getPracticePools, practiceItemsOf, practiceReadyOf, type PracticePools } from './drills';
import { recordFlashcardReview } from './flashcards';
import { getPracticeMisses, recordPracticeAnswer } from './practiceLog';
import { runInTransactionAsync } from './transaction';
import { setLeitnerBoxIn, writingScheduling } from './writing';

/** Each format is asked for this many more than its share, for what the spacing rules leave out (docs/practice.md 7). */
export const SESSION_SPARE = 4;

/** The subjects (`w:<word id>`, `k:<kanji id>`) an item is about: what "Again" leaves out of the next session. */
export function practiceSubjects(item: PracticeItem): string[] {
  switch (item.format) {
    case 'flashcards':
    case 'produce':
      return [item.card.kind === 'kanji' ? kanjiSubject(item.card.refId) : wordSubject(item.card.refId)];
    case 'cloze':
      return [wordSubject(item.item.word.id), kanjiSubject(item.item.target.id)];
    default:
      return [wordSubject(item.item.word.id)];
  }
}

/**
 * Each chosen format's pool as a session takes it: missed words first, then the weakest memory. The word drills put the
 * missed words first; Readings and Listening keep their own misses, so each has its pool.
 */
export async function getPracticeSessionPools(
  source: DrillSettings['source'],
  formats: readonly PracticeFormat[] = PRACTICE_FORMATS,
  now: Date = new Date(),
  exclude: readonly string[] = [],
): Promise<PracticePools> {
  const misses = await getPracticeMisses(now);
  const excludeWords = exclude.filter((s) => s.startsWith('w:')).map((s) => Number(s.slice(2)));
  const pools = await Promise.all(
    formats.map((format) =>
      getPracticePools(
        { source, prefer: format === 'flashcards' || format === 'produce' ? undefined : misses[format], exclude: excludeWords },
        [format],
        now,
        { session: true },
      ),
    ),
  );
  return Object.assign({}, ...pools);
}

/** How many items of each format a session of `count` draws from the head of its pool (0: none). */
function sessionHeads(pool: PracticePools, formats: readonly PracticeFormat[], count: number): (format: PracticeFormat) => number {
  const ready = practiceReadyOf(pool);
  const quotas = planQuotas(
    count,
    Object.fromEntries(formats.map((format) => [format, ready[format]])) as Partial<Record<PracticeFormat, number>>,
  );
  return (format) => ((quotas[format] ?? 0) > 0 ? Math.min((quotas[format] ?? 0) + SESSION_SPARE, PRACTICE_COUNT_MAX) : 0);
}

/** The subjects of the first `count` entries of a format's pool: those of the questions built from them. */
function poolSubjects(pool: PracticePools, format: PracticeFormat, count: number): string[][] {
  switch (format) {
    case 'flashcards':
    case 'produce':
      return (pool[format] ?? []).slice(0, count).map((c) => [c.kind === 'kanji' ? kanjiSubject(c.refId) : wordSubject(c.refId)]);
    case 'reading':
    case 'listening':
      return (pool[format] ?? []).slice(0, count).map((e) => [wordSubject(e.word.id)]);
    case 'cloze':
      return (pool.cloze ?? []).slice(0, count).map((p) => [wordSubject(p.word_id), kanjiSubject(p.kanji_id)]);
    case 'compounds':
      return (pool.compounds?.chosen ?? []).slice(0, count).map((w) => [wordSubject(w.id)]);
  }
}

/** Orders tried by `practiceSessionSize`. */
const SIZE_SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

/**
 * How many items a session of these choices holds, without building its questions; null when that is not certain. The
 * session draws its pools again, and words equally weak come in another order each time: so the number is only promised
 * when the session is full in every order with some to spare, or asks one format of one word a question. Any other small
 * pool gives less than its formats add up to (a subject comes at most twice, never close together; Fill the gap has two
 * subjects), and how much less depends on the order.
 */
export function practiceSessionSize(pool: PracticePools, formats: readonly PracticeFormat[], count: number): number | null {
  const chosen = PRACTICE_FORMATS.filter((format) => formats.includes(format));
  const heads = sessionHeads(pool, chosen, count);
  const asking = chosen.filter((format) => heads(format) > 0);
  const subjects = new Map(asking.map((format) => [format, poolSubjects(pool, format, PRACTICE_COUNT_MAX)]));
  const sizes = SIZE_SEEDS.map((seed) => {
    const { shuffle } = createRandom(seed);
    const candidates: Partial<Record<PracticeFormat, SessionCandidate<null>[]>> = {};
    for (const format of asking) {
      candidates[format] = shuffle(subjects.get(format) ?? []).slice(0, heads(format)).map((s) => ({ item: null, subjects: s }));
    }
    return buildSession(candidates, count, seed).length;
  });
  if (asking.length <= 1 && asking[0] !== 'cloze') return sizes[0];
  const drawn = asking.reduce((sum, format) => sum + Math.min(heads(format), subjects.get(format)?.length ?? 0), 0);
  return drawn > count && sizes.every((n) => n === count) ? count : null;
}

/**
 * The practice session the sheet's choices ask for (docs/practice.md 3.2): each chosen format's items (missed words
 * first, then the weakest memory), mixed by `buildSession`. A short pool gives a short session. `seed` fixes the
 * order for tests; `exclude` (subjects, see `practiceSubjects`) leaves out what an earlier session already asked, for
 * "Again". Only the chosen formats' pools are fetched, once: the quotas come from their sizes and the items from
 * their heads.
 */
export async function buildPracticeSession(
  settings: DrillSettings,
  now: Date = new Date(),
  seed: number = Math.floor(Math.random() * 0x100000000),
  exclude: readonly string[] = [],
): Promise<PracticeItem[]> {
  const { source, count } = settings;
  const chosen = PRACTICE_FORMATS.filter((format) => settings.formats.includes(format));
  const skip = new Set(exclude);
  const pool = await getPracticeSessionPools(source, chosen, now, exclude);
  const heads = sessionHeads(pool, chosen, count);
  const take = <F extends PracticeFormat>(format: F) =>
    heads(format) > 0 ? practiceItemsOf(pool, format, heads(format)) : practiceItemsOf({}, format, 0);

  const [flashcards, produce, reading, listening, cloze, compounds] = await Promise.all([
    take('flashcards'),
    take('produce'),
    take('reading'),
    take('listening'),
    take('cloze'),
    take('compounds'),
  ]);

  const items: PracticeItem[] = [
    ...flashcards.map((card): PracticeItem => ({ format: 'flashcards', card })),
    ...produce.map((card): PracticeItem => ({ format: 'produce', card })),
    ...reading.map((item): PracticeItem => ({ format: 'reading', item })),
    ...listening.map((item): PracticeItem => ({ format: 'listening', item })),
    ...cloze.map((item): PracticeItem => ({ format: 'cloze', item })),
    ...compounds.map((item): PracticeItem => ({ format: 'compounds', item })),
  ];
  const candidates: Partial<Record<PracticeFormat, SessionCandidate<PracticeItem>[]>> = {};
  for (const item of items) {
    const subjects = practiceSubjects(item);
    if (subjects.some((subject) => skip.has(subject))) continue;
    (candidates[item.format] ??= []).push({ item, subjects });
  }
  return buildSession(candidates, count, seed).map((slot) => slot.item);
}

/** One answer to a practice item, as the question reports it. */
export interface PracticeAnswerGiven {
  correct: boolean;
  /** Compounds: the kanji just written. */
  kanjiId?: number;
}

/** What a card answer adds: the style it was asked in, how long it was shown before it was rated. */
export interface PracticeAnswerExtra {
  style?: CardStyle;
  durationMs?: number;
}

/**
 * Saves one practice answer (docs/practice.md 4), on the phone's Practice and in Onigi Reader's drills alike:
 * - Flashcards and English → Japanese: a practice review (`review_log.practice = 1`; only a card's first rating of the
 *   day moves its memory, `holdSameDay`), Fine = Good, Forgot = Again.
 * - Readings, Listening, Fill the gap and Compounds: a `practice_log` row (Compounds one per kanji written); a missed
 *   compound kanji also goes back to Starting, as the Compounds drill always did.
 * `reset` says a kanji's box changed (the caller tells the screens showing progress).
 */
export async function savePracticeAnswer(
  item: PracticeItem,
  answer: PracticeAnswerGiven,
  extra: PracticeAnswerExtra = {},
  now: Date = new Date(),
): Promise<{ reset: boolean }> {
  switch (item.format) {
    case 'flashcards':
    case 'produce':
      await recordFlashcardReview(item.card.kind, item.card.refId, answer.correct ? 'good' : 'again', {
        practice: true,
        produce: item.card.produce,
        style: extra.style,
        durationMs: extra.durationMs,
        now,
      });
      return { reset: false };
    case 'reading':
    case 'listening':
      await recordPracticeAnswer({ format: item.format, wordId: item.item.word.id, correct: answer.correct }, now);
      return { reset: false };
    case 'cloze':
      await recordPracticeAnswer(
        { format: 'cloze', wordId: item.item.word.id, kanjiId: item.item.target.id, correct: answer.correct },
        now,
      );
      return { reset: false };
    case 'compounds': {
      const kanji = item.item.kanji.find((k) => k.id === answer.kanjiId);
      const logged = { format: 'compounds', wordId: item.item.word.id, kanjiId: kanji?.id ?? null, correct: answer.correct } as const;
      if (answer.correct || !kanji || kanji.leitnerBox === 1) {
        await recordPracticeAnswer(logged, now);
        return { reset: false };
      }
      // One transaction: the miss and the box it sends the kanji back to are both kept, or neither.
      const scheduling = await writingScheduling();
      await runInTransactionAsync(getDatabase(), async (txn) => {
        await recordPracticeAnswer(logged, now, txn);
        await setLeitnerBoxIn(txn, kanji.id, 1, scheduling);
      });
      return { reset: true };
    }
  }
}

/**
 * A round of one format on its own (Onigi Reader's drills): from the learner's practice source (the Practice sheet's,
 * the `drills` setting), the words missed lately in that format first, as a practice session asks them.
 */
export async function getDrillRequest(format: PracticeLogFormat, count: number, now: Date = new Date()): Promise<DrillRequest> {
  const [{ source }, misses] = await Promise.all([getDrillSettings(), getPracticeMisses(now)]);
  return { count, source, prefer: misses[format] };
}
