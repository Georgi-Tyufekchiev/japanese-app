import { useEffect, useState, type ReactNode } from 'react';

import {
  countSlippingCards,
  getExtraNewFlashcards,
  getFlashcardPracticeQueue,
  getProductionPracticeQueue,
  getFlashcardQueue,
  getFlashcardSettings,
  getMixedFlashcards,
  getMixSettings,
} from '@/services/db/flashcards';
import { getDrillSettings } from '@/services/db/drills';
import { getDashboardStats, getTroubleKanji } from '@/services/db/queries';
import { getUiSettings, type UiSettings } from '@/services/db/settings';
import type { TodayPlan } from '@/services/db/today';
import { getNewKanji, getWritingPracticeQueue, getWritingQueue, getWritingSettings } from '@/services/db/writing';
import type { CustomList, TroubleKanji } from '@/types/kanji';
import {
  EXTRA_NEW_CARDS,
  EXTRA_NEW_KANJI,
  type FlashcardDeck,
  type MixSettings,
  type PracticeSource,
  type WritingSource,
} from '@/types/review';
import { usableWritingSource } from '@/utils/listRefs';
import type { ReviewMode } from '@/utils/wordReview';

import { readLists } from '../lists/order';
import { CompoundDrill } from '../drills/CompoundDrill';
import { ListReview } from '../drills/ListReview';
import { ClozeDrill, ListeningDrill, ReadingDrill, type DrillId } from '../drills/Drills';
import type { RoundId } from '../actions';
import type { Loaded } from '../useLoad';
import { FlashcardSession, type SessionStart } from './FlashcardSession';
import { useRoundRequest } from './roundRequest';
import { WritingSession, type WritingStart } from './WritingSession';

/*
 * The rounds Today and Practice start (docs/pc-redesign.md 4): the queues live on Today, the practice kinds on
 * Practice, and both start the same sessions from the same facts. The letter keys that started a round are gone (P8):
 * a round starts from a button, or from Ctrl+K, which leaves a request (`roundRequest.ts`) that the open page takes
 * once its facts are read. The facts are the phone's queues; the page that is open shows the part it needs.
 */

export type Queue = 'writing' | FlashcardDeck;
type Counts = { due: number; fresh: number };

export interface Hub {
  source: WritingSource;
  lists: CustomList[];
  counts: Record<Queue, Counts>;
  /** Kanji due today outside the writing source: today's session can't reach them. */
  dueElsewhere: number;
  /** Due reviews past the daily limits (Settings): they wait for the next day. */
  waiting: number;
  canPractise: Record<Queue, boolean>;
  /** Some English -> Japanese card can be practised now. */
  canPractiseProduction: boolean;
  canLearnNew: Record<Queue, boolean>;
  practiceCount: number;
  tricky: TroubleKanji[];
  /** Flashcards that keep slipping (SLIP_LAPSES). */
  slipping: number;
  mix: MixSettings;
  mixCounts: { kanji: number; verbs: number; adjectives: number; extras: number[] };
  started: number;
  /** Where the drills take their words: the Practice sheet's source, shared with the phone. */
  drillSource: PracticeSource;
}

/** What a page has read already and passes in, so nothing is read twice (Today: its plan, the lists, the ui setting). */
export interface HubKnown {
  plan?: TodayPlan;
  lists?: CustomList[];
  ui?: UiSettings;
}

const queueCounts = (queue: { due: unknown[]; fresh: unknown[] }): Counts => ({ due: queue.due.length, fresh: queue.fresh.length });

/**
 * The queues' facts, from the same queues and rules as the phone's Review tab. With Today's plan (built from the same
 * queues) the three queues are not built again: their counts and what waits come from the plan.
 */
export async function loadHub(now: Date = new Date(), known: HubKnown = {}): Promise<Hub> {
  const [writing, cardSettings, lists, ui, savedMix, drills] = await Promise.all([
    getWritingSettings(),
    getFlashcardSettings(),
    known.lists ?? readLists(),
    known.ui ?? getUiSettings(),
    getMixSettings(),
    getDrillSettings(),
  ]);
  // The saved list by name; one that is gone falls back to all kanji (as Today counts it). One without words is no
  // longer offered for the mixed review.
  const source = usableWritingSource(writing.source, lists);
  const usable = (id: number | null) => (lists.some((l) => l.id === id && l.wordCount > 0) ? id : null);
  const mix = {
    ...savedMix,
    verbListId: usable(savedMix.verbListId),
    adjectiveListId: usable(savedMix.adjectiveListId),
    extraLists: savedMix.extraLists.filter((extra) => usable(extra.listId) !== null),
  };
  const { plan } = known;
  // Kanji due outside the source need the source's own due list: built only when the source is not all kanji.
  const [queue, allDue, main, mine, practice, newKanji, newMain, newMine, stats, tricky, slipping, mixed, produceCards] = await Promise.all([
    plan && source.kind === 'all' ? null : getWritingQueue(source, writing.dailyNewLimit),
    source.kind === 'all' ? null : getWritingQueue({ kind: 'all' }, 0),
    plan ? null : getFlashcardQueue(cardSettings, now, 'main'),
    plan ? null : getFlashcardQueue(cardSettings, now, 'mine'),
    Promise.all([
      getWritingPracticeQueue(source, [], 1),
      getFlashcardPracticeQueue([], 1, now, 'main'),
      getFlashcardPracticeQueue([], 1, now, 'mine'),
    ]),
    getNewKanji(source, 1),
    getExtraNewFlashcards(cardSettings, 1, now, 'main'),
    getExtraNewFlashcards(cardSettings, 1, now, 'mine'),
    getDashboardStats(),
    getTroubleKanji(),
    countSlippingCards(),
    getMixedFlashcards(mix, now),
    getProductionPracticeQueue([], 1, now),
  ]);
  const inSource = new Set(queue?.due.map((k) => k.id) ?? []);
  return {
    source,
    lists,
    counts: plan
      ? { writing: plan.writing, main: plan.flashcards, mine: plan.myWords }
      : { writing: queueCounts(queue!), main: queueCounts(main!), mine: queueCounts(mine!) },
    dueElsewhere: allDue ? allDue.due.filter((k) => !inSource.has(k.id)).length : 0,
    waiting: plan ? plan.waiting : queue!.waiting + main!.waiting + mine!.waiting,
    canPractise: { writing: practice[0].length > 0, main: practice[1].length > 0, mine: practice[2].length > 0 },
    canPractiseProduction: produceCards.length > 0,
    canLearnNew: { writing: newKanji.length > 0, main: newMain.length > 0, mine: newMine.length > 0 },
    practiceCount: ui.practiceCount,
    tricky,
    slipping,
    mix,
    mixCounts: { kanji: mixed.kanji.length, verbs: mixed.verbs.length, adjectives: mixed.adjectives.length, extras: mixed.extras.map((c) => c.length) },
    started: stats.totalKanji - stats.newCount,
    drillSource: drills.source,
  };
}

/** The drills (practice only, as on the phone). */
export const DRILLS: { id: DrillId | 'compounds'; title: string; text: string; needsKanji: boolean }[] = [
  { id: 'compounds', title: 'Compounds', text: 'Write words kanji by kanji.', needsKanji: true },
  { id: 'reading', title: 'Readings', text: 'Choose how a word is read.', needsKanji: true },
  { id: 'listening', title: 'Listening', text: 'Hear a word, choose it.', needsKanji: true },
  { id: 'cloze', title: 'Fill the gap', text: 'Choose the hidden kanji.', needsKanji: true },
];

export type Running =
  | { kind: 'cards'; start: SessionStart }
  | { kind: 'writing'; start: WritingStart }
  | { kind: 'drill'; drill: DrillId | 'compounds' }
  | { kind: 'list'; listId: number; mode: ReviewMode; count: number };

export type StartRound = (round: Running) => void;

/**
 * A page that can start rounds: while one runs it takes the whole pane, and the page (and its facts) is read again
 * when it ends. The page is a function of `start`, so it is unmounted while a round runs.
 */
export function RoundHost({ children }: { children: (start: StartRound) => ReactNode }) {
  const [running, setRunning] = useState<Running | null>(null);
  const exit = () => setRunning(null);
  // A round takes the whole window (docs/pc-redesign.md 6, F5, F6): the rail is hidden while it runs (shell.css).
  const inRound = running !== null;
  useEffect(() => {
    if (!inRound) return;
    document.documentElement.dataset.session = '';
    return () => {
      delete document.documentElement.dataset.session;
    };
  }, [inRound]);
  if (running?.kind === 'cards') return <FlashcardSession start={running.start} onExit={exit} />;
  if (running?.kind === 'writing') return <WritingSession start={running.start} onExit={exit} />;
  if (running?.kind === 'list') return <ListReview listId={running.listId} mode={running.mode} count={running.count} onExit={exit} />;
  if (running?.kind === 'drill') {
    const Drill = { compounds: CompoundDrill, reading: ReadingDrill, listening: ListeningDrill, cloze: ClozeDrill }[running.drill];
    return <Drill onExit={exit} />;
  }
  return <>{children(setRunning)}</>;
}

/** One queue as a row of Today's table. */
export interface QueueRow {
  queue: Queue;
  title: string;
  detail: string;
  accent: 'indigo' | 'sage' | 'amber';
  start: () => void;
  practise: () => void;
  learnNew: () => void;
  newLabel: string;
}

/**
 * Which queue the one Start of Today begins with: the first with something left. The flashcards come first because
 * the PC's plan is cards and words (the pen is mostly on the tablet); R3 may change the order, which is only this list.
 */
export const START_ORDER: readonly Queue[] = ['main', 'mine', 'writing'];

/**
 * The facts of a page that starts rounds, and the request Ctrl+K may leave it: a queue starts (its practice once
 * nothing is left), or the mixed review, English → Japanese practice, the tricky kanji, a list's words or a drill, on
 * Today and on Practice alike.
 */
export function useRounds(start: StartRound, hub: Loaded<Hub>) {
  const ready = hub.state === 'ready' ? hub.value : null;
  const count = ready?.practiceCount ?? 10;
  const rows: QueueRow[] = [
    {
      queue: 'writing',
      title: 'Writing',
      detail: 'With the pen',
      accent: 'indigo',
      start: () => start({ kind: 'writing', start: { kind: 'today' } }),
      practise: () => start({ kind: 'writing', start: { kind: 'practice', count } }),
      learnNew: () => start({ kind: 'writing', start: { kind: 'new' } }),
      newLabel: `${EXTRA_NEW_KANJI} more new kanji`,
    },
    {
      queue: 'main',
      title: 'Kanji',
      detail: 'Started kanji and their words',
      accent: 'sage',
      start: () => start({ kind: 'cards', start: { deck: 'main', kind: 'today' } }),
      practise: () => start({ kind: 'cards', start: { deck: 'main', kind: 'practice', count } }),
      learnNew: () => start({ kind: 'cards', start: { deck: 'main', kind: 'new' } }),
      newLabel: `${EXTRA_NEW_CARDS} more new cards`,
    },
    {
      queue: 'mine',
      title: 'My words',
      detail: 'Words you picked',
      accent: 'amber',
      start: () => start({ kind: 'cards', start: { deck: 'mine', kind: 'today' } }),
      practise: () => start({ kind: 'cards', start: { deck: 'mine', kind: 'practice', count } }),
      learnNew: () => start({ kind: 'cards', start: { deck: 'mine', kind: 'new' } }),
      newLabel: `${EXTRA_NEW_CARDS} more new words`,
    },
  ];
  const left = (queue: Queue) => (ready ? ready.counts[queue].due + ready.counts[queue].fresh : 0);
  const mixTotal = ready ? ready.mixCounts.kanji + ready.mixCounts.verbs + ready.mixCounts.adjectives + ready.mixCounts.extras.reduce((a, b) => a + b, 0) : 0;
  const startMix = () => mixTotal > 0 && start({ kind: 'cards', start: { deck: 'main', kind: 'mix' } });
  const startProduction = () => ready?.canPractiseProduction && start({ kind: 'cards', start: { deck: 'main', kind: 'practice', count, produce: true } });
  const startTricky = () => ready && ready.tricky.length > 0 && start({ kind: 'writing', start: { kind: 'tricky' } });
  const startSlipping = () => start({ kind: 'cards', start: { deck: 'main', kind: 'slipping' } });
  const startDueElsewhere = () => start({ kind: 'writing', start: { kind: 'dueElsewhere' } });
  // The started kanji's words need a kanji started; My words and lists bring their own words.
  const canDrill = (drill: (typeof DRILLS)[number]) =>
    !drill.needsKanji || (ready !== null && (ready.drillSource.kind !== 'started' || ready.started > 0));
  const startDrill = (drill: DrillId | 'compounds') => start({ kind: 'drill', drill });

  // The list review's choices, kept while the page is open: the first list with words, Meanings.
  const [listChoice, setListChoice] = useState<{ listId: number | null; mode: ReviewMode }>({ listId: null, mode: 'meaning' });
  const wordLists = ready ? ready.lists.filter((l) => l.wordCount > 0) : [];
  const reviewList = listChoice.listId ?? wordLists[0]?.id ?? null;
  const startList = () => reviewList !== null && start({ kind: 'list', listId: reviewList, mode: listChoice.mode, count });

  /** Starts a round by its id, with the rules the buttons have; false when there is nothing to start. */
  const begin = (round: RoundId): boolean => {
    if (!ready) return false;
    const run = (can: boolean, go: () => unknown): boolean => {
      if (can) go();
      return can;
    };
    switch (round) {
      case 'mix':
        return run(mixTotal > 0, startMix);
      case 'production':
        return run(ready.canPractiseProduction, startProduction);
      case 'tricky':
        return run(ready.tricky.length > 0, startTricky);
      case 'list':
        return run(reviewList !== null, startList);
      case 'writing':
      case 'main':
      case 'mine': {
        const row = rows.find((r) => r.queue === round)!;
        return left(round) > 0 ? run(true, row.start) : run(ready.canPractise[round], row.practise);
      }
      default: {
        const drill = DRILLS.find((d) => d.id === round);
        return run(!!drill && canDrill(drill), () => startDrill(round as DrillId | 'compounds'));
      }
    }
  };

  // A request from Ctrl+K waits for the facts, then starts its round, or says why not.
  const request = useRoundRequest((s) => s.pending);
  useEffect(() => {
    if (!ready || !request) return;
    const taken = useRoundRequest.getState().take();
    if (taken && !begin(taken.round)) useRoundRequest.getState().say(`Nothing to start in ${taken.what} right now.`);
  });

  return {
    hub,
    rows,
    left,
    count,
    mixTotal,
    wordLists,
    listChoice,
    setListChoice,
    reviewList,
    canDrill,
    startMix,
    startProduction,
    startTricky,
    startSlipping,
    startDueElsewhere,
    startList,
    startDrill,
  };
}

export type Rounds = ReturnType<typeof useRounds>;
