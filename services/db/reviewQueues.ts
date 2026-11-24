import type { FlashcardQueue, FlashcardSettings, WritingQueue, WritingSettings, WritingSource } from '@/types/review';
import { usableWritingSource, type NamedList } from '@/utils/listRefs';

import { countSlippingCards, flashcardDay, getFlashcardQueue, getFlashcardSettings, type FlashcardDay } from './flashcards';
import { getFsrsParameters } from './fsrsParameters';
import { getWritingQueue, getWritingSettings, writingDayCounts } from './writing';

/** The writing review's queues: the chosen source's, and what "Review all due" serves besides. */
export interface ReviewWritingQueues {
  settings: WritingSettings;
  /** The writing source as the session uses it (`usableWritingSource`). */
  source: WritingSource;
  queue: WritingQueue;
  /** Kanji due today outside the chosen source (0 for All kanji): the session can't reach them. */
  dueOutside: number;
  /** What "Review all due" serves: every source's due kanji, within the daily review limit. */
  allDue: number;
}

/** The Review tab's queues (Writing, Kanji, Words) and its count of cards that keep slipping. */
export interface ReviewQueues extends ReviewWritingQueues {
  cardSettings: FlashcardSettings;
  /** The Kanji queue: kanji recognition cards (the `main` deck). */
  cards: FlashcardQueue;
  /** The Words queue: My words' cards (the `mine` deck). */
  myWords: FlashcardQueue;
  /** Flashcards that keep slipping (SLIP_LAPSES) and can be asked now. */
  slipping: number;
}

/**
 * The writing queues for `settings` (the chosen source, and all kanji when the source is narrower), sharing the day's
 * counts and the priority lists. `lists` are the learner's lists, read already (a list source is resolved against
 * them). `known` takes what the caller has read: the writing FSRS parameters (null = the defaults) and the day.
 */
export async function getReviewWritingQueues(
  settings: WritingSettings,
  lists: readonly NamedList[],
  now: Date = new Date(),
  known: { parameters?: number[] | null; day?: FlashcardDay } = {},
): Promise<ReviewWritingQueues> {
  const source = usableWritingSource(settings.source, lists);
  const at = now.toISOString();
  const parameters = known.parameters !== undefined ? known.parameters : (await getFsrsParameters()).writing?.parameters ?? null;
  const shared = {
    settings,
    parameters,
    priorityListIds: await (known.day ?? flashcardDay(await getFlashcardSettings(), now)).priorityListIds(),
    dayCounts: writingDayCounts(at),
  };
  const [queue, all] = await Promise.all([
    getWritingQueue(source, settings.dailyNewLimit, at, shared),
    source.kind === 'all' ? null : getWritingQueue({ kind: 'all' }, 0, at, shared),
  ]);
  const inSource = new Set(queue.due.map((k) => k.id));
  return {
    settings,
    source,
    queue,
    dueOutside: all ? all.due.filter((k) => !inSource.has(k.id)).length : 0,
    allDue: all ? all.due.length : queue.due.length,
  };
}

/**
 * Everything the Review tab's queue rows show, worked out once (as Today does, `getTodayPlan`): the settings and FSRS
 * parameters read once, one `flashcardDay` for both decks, the writing day's counts shared by its queues, and the
 * slipping count from the queues already built.
 */
export async function getReviewQueues(lists: readonly NamedList[], now: Date = new Date()): Promise<ReviewQueues> {
  const [settings, cardSettings, fsrs] = await Promise.all([getWritingSettings(), getFlashcardSettings(), getFsrsParameters()]);
  const day = flashcardDay(cardSettings, now, fsrs.flashcards?.parameters ?? null);
  const decks = Promise.all([getFlashcardQueue(cardSettings, now, 'main', day), getFlashcardQueue(cardSettings, now, 'mine', day)]);
  const [writing, [cards, myWords], slipping] = await Promise.all([
    getReviewWritingQueues(settings, lists, now, { parameters: fsrs.writing?.parameters ?? null, day }),
    decks,
    countSlippingCards(now, { settings: cardSettings, queues: () => decks }),
  ]);
  return { ...writing, cardSettings, cards, myWords, slipping };
}
