import type { PracticeItem } from '@/types/practice';
import { PRACTICE_COUNT_MAX, PRACTICE_FORMATS, type DrillSettings, type PracticeFormat } from '@/types/review';
import { buildSession, kanjiSubject, planQuotas, wordSubject, type SessionCandidate } from '@/utils/practiceSession';

import { getPracticePools, practiceItemsOf, practiceReadyOf, type PracticePools } from './drills';
import { getPracticeMisses } from './practiceLog';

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
  const misses = await getPracticeMisses(now);
  const skip = new Set(exclude);
  const excludeWords = exclude.filter((s) => s.startsWith('w:')).map((s) => Number(s.slice(2)));
  // The word drills put the missed words first; Readings and Listening keep their own misses, so each has its pool.
  const pools = await Promise.all(
    chosen.map((format) =>
      getPracticePools(
        { source, prefer: format === 'flashcards' || format === 'produce' ? undefined : misses[format], exclude: excludeWords },
        [format],
        now,
        { session: true },
      ),
    ),
  );
  const pool: PracticePools = Object.assign({}, ...pools);
  const ready = practiceReadyOf(pool);
  const quotas = planQuotas(
    count,
    Object.fromEntries(chosen.map((format) => [format, ready[format]])) as Partial<Record<PracticeFormat, number>>,
  );
  const asked = (format: PracticeFormat) => Math.min((quotas[format] ?? 0) + SESSION_SPARE, PRACTICE_COUNT_MAX);
  const wanted = (format: PracticeFormat) => (quotas[format] ?? 0) > 0;
  const take = <F extends PracticeFormat>(format: F) =>
    wanted(format) ? practiceItemsOf(pool, format, asked(format)) : practiceItemsOf({}, format, 0);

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
