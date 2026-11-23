import type { PracticeItem } from '@/types/practice';
import { PRACTICE_COUNT_MAX, PRACTICE_FORMATS, type DrillSettings, type PracticeFormat } from '@/types/review';
import { buildSession, kanjiSubject, planQuotas, wordSubject, type SessionCandidate } from '@/utils/practiceSession';

import { getClozeDrill, getCompoundDrill, getListeningDrill, getPracticeReady, getReadingDrill } from './drills';
import { getFlashcardPracticeQueue, getProductionPracticeQueue } from './flashcards';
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
 * "Again".
 */
export async function buildPracticeSession(
  settings: DrillSettings,
  now: Date = new Date(),
  seed: number = Math.floor(Math.random() * 0x100000000),
  exclude: readonly string[] = [],
): Promise<PracticeItem[]> {
  const { source, count } = settings;
  const chosen = PRACTICE_FORMATS.filter((format) => settings.formats.includes(format));
  const ready = await getPracticeReady(source, now);
  const quotas = planQuotas(
    count,
    Object.fromEntries(chosen.map((format) => [format, ready[format]])) as Partial<Record<PracticeFormat, number>>,
  );
  const asked = (format: PracticeFormat) => Math.min((quotas[format] ?? 0) + SESSION_SPARE, PRACTICE_COUNT_MAX);
  const misses = await getPracticeMisses(now);
  const skip = new Set(exclude);
  const excludeWords = exclude.filter((s) => s.startsWith('w:')).map((s) => Number(s.slice(2)));
  const request = (format: 'reading' | 'listening' | 'cloze' | 'compounds') => ({
    count: asked(format),
    source,
    prefer: misses[format],
    exclude: excludeWords,
  });
  const wanted = (format: PracticeFormat) => (quotas[format] ?? 0) > 0;
  const none = <T>(): Promise<T[]> => Promise.resolve([]);

  const [flashcards, produce, reading, listening, cloze, compounds] = await Promise.all([
    wanted('flashcards')
      ? getFlashcardPracticeQueue([], asked('flashcards'), now, 'main', { scope: source, weakest: true })
      : none<never>(),
    wanted('produce') ? getProductionPracticeQueue([], asked('produce'), now, 'all', { scope: source }) : none<never>(),
    wanted('reading') ? getReadingDrill(request('reading')) : none<never>(),
    wanted('listening') ? getListeningDrill(request('listening')) : none<never>(),
    wanted('cloze') ? getClozeDrill(request('cloze')) : none<never>(),
    wanted('compounds') ? getCompoundDrill(request('compounds')) : none<never>(),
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
