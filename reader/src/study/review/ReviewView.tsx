import { useEffect, useState } from 'react';

import {
  countSlippingCards,
  getExtraNewFlashcards,
  getFlashcardForecast,
  getFlashcardPracticeQueue,
  getProductionPracticeQueue,
  getFlashcardQueue,
  getFlashcardSettings,
  getMixedFlashcards,
  getMixSettings,
  updateMixSettings,
} from '@/services/db/flashcards';
import { getDrillSettings, updateDrillSettings } from '@/services/db/drills';
import { getCustomLists, getDashboardStats, getTroubleKanji } from '@/services/db/queries';
import { getUiSettings, updateUiSettings } from '@/services/db/settings';
import { getNewKanji, getWritingPracticeQueue, getWritingQueue, getWritingSettings, updateWritingSettings } from '@/services/db/writing';
import { leitnerName, type CustomList, type DashboardStats, type TroubleKanji } from '@/types/kanji';
import {
  decodeWritingSource,
  DRILL_DIFFICULTIES,
  encodeWritingSource,
  EXTRA_NEW_CARDS,
  EXTRA_NEW_KANJI,
  MIX_EXTRA_LISTS_MAX,
  MIX_KIND_MAX,
  PRACTICE_ROUND_MAX,
  type DrillDifficulty,
  type FlashcardDeck,
  type ForecastDay,
  type MixSettings,
  type WritingSource,
} from '@/types/review';
import { reviewHeadline } from '@/utils/encouragement';
import type { ReviewMode } from '@/utils/wordReview';
import { estimateMinutes } from '@/utils/today';

import { Bars, dayLabel } from '../../ui/Bars';
import { useDataStore } from '../dataStore';
import { navigate } from '../nav';
import { useLoad } from '../useLoad';
import { CompoundDrill } from '../drills/CompoundDrill';
import { ListReview } from '../drills/ListReview';
import { ClozeDrill, ListeningDrill, NumbersDrill, ReadingDrill, type DrillId } from '../drills/Drills';
import { FlashcardSession, type SessionStart } from './FlashcardSession';
import { WritingSession, type WritingStart } from './WritingSession';

type Counts = { due: number; fresh: number };
type Queue = 'writing' | FlashcardDeck;

interface Hub {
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
  forecast: ForecastDay[];
  stats: DashboardStats;
  tricky: TroubleKanji[];
  /** Flashcards that keep slipping (SLIP_LAPSES). */
  slipping: number;
  mix: MixSettings;
  mixCounts: { kanji: number; verbs: number; adjectives: number; extras: number[] };
  difficulty: DrillDifficulty;
  started: number;
}

/** Review's facts, from the same queues and rules as the phone's Review tab. */
async function loadHub(): Promise<Hub> {
  const now = new Date();
  const [writing, cardSettings, lists, ui, savedMix, drill] = await Promise.all([
    getWritingSettings(),
    getFlashcardSettings(),
    getCustomLists(),
    getUiSettings(),
    getMixSettings(),
    getDrillSettings(),
  ]);
  // A deleted list falls back to all kanji; one without words is no longer offered for the mixed review.
  const saved = writing.source;
  const source = saved.kind === 'list' && !lists.some((l) => l.id === saved.listId) ? ({ kind: 'all' } as const) : saved;
  const usable = (id: number | null) => (lists.some((l) => l.id === id && l.wordCount > 0) ? id : null);
  const mix = {
    ...savedMix,
    verbListId: usable(savedMix.verbListId),
    adjectiveListId: usable(savedMix.adjectiveListId),
    extraLists: savedMix.extraLists.filter((extra) => usable(extra.listId) !== null),
  };
  const [queue, allDue, main, mine, practice, newKanji, newMain, newMine, forecast, stats, tricky, slipping, mixed, produceCards] = await Promise.all([
    getWritingQueue(source, writing.dailyNewLimit),
    source.kind === 'all' ? null : getWritingQueue({ kind: 'all' }, 0),
    getFlashcardQueue(cardSettings, now, 'main'),
    getFlashcardQueue(cardSettings, now, 'mine'),
    Promise.all([
      getWritingPracticeQueue(source, [], 1),
      getFlashcardPracticeQueue([], 1, now, 'main'),
      getFlashcardPracticeQueue([], 1, now, 'mine'),
    ]),
    getNewKanji(source, 1),
    getExtraNewFlashcards(cardSettings, 1, now, 'main'),
    getExtraNewFlashcards(cardSettings, 1, now, 'mine'),
    getFlashcardForecast(7, now),
    getDashboardStats(),
    getTroubleKanji(),
    countSlippingCards(),
    getMixedFlashcards(mix, now),
    getProductionPracticeQueue([], 1, now),
  ]);
  const inSource = new Set(queue.due.map((k) => k.id));
  return {
    source,
    lists,
    counts: {
      writing: { due: queue.due.length, fresh: queue.fresh.length },
      main: { due: main.due.length, fresh: main.fresh.length },
      mine: { due: mine.due.length, fresh: mine.fresh.length },
    },
    dueElsewhere: allDue ? allDue.due.filter((k) => !inSource.has(k.id)).length : 0,
    waiting: queue.waiting + main.waiting + mine.waiting,
    canPractise: { writing: practice[0].length > 0, main: practice[1].length > 0, mine: practice[2].length > 0 },
    canPractiseProduction: produceCards.length > 0,
    canLearnNew: { writing: newKanji.length > 0, main: newMain.length > 0, mine: newMine.length > 0 },
    practiceCount: ui.practiceCount,
    forecast,
    stats,
    tricky,
    slipping,
    mix,
    mixCounts: { kanji: mixed.kanji.length, verbs: mixed.verbs.length, adjectives: mixed.adjectives.length, extras: mixed.extras.map((c) => c.length) },
    difficulty: drill.difficulty,
    started: stats.totalKanji - stats.newCount,
  };
}

/** The drills (practice only, as on the phone), with their keys on the Review page. */
const DRILLS: { id: DrillId | 'compounds'; key: string; title: string; text: string; accent: 'indigo' | 'sage' | 'amber'; needsKanji: boolean }[] = [
  { id: 'compounds', key: 'k', title: 'Compounds', text: 'Write words of kanji you know, one kanji at a time, with the pen.', accent: 'indigo', needsKanji: true },
  { id: 'reading', key: 'r', title: 'Reading', text: 'A word in kanji you have started: choose how it is read.', accent: 'indigo', needsKanji: true },
  { id: 'listening', key: 'l', title: 'Listening', text: 'Hear a word, choose it among four written ones.', accent: 'indigo', needsKanji: true },
  { id: 'cloze', key: 'c', title: 'Cloze', text: 'A word or sentence with a kanji hidden: choose the one that fills the gap.', accent: 'sage', needsKanji: true },
  { id: 'numbers', key: 'n', title: 'Numbers', text: 'Counters, times, dates and prices, with the slips people really make.', accent: 'amber', needsKanji: false },
];

const DIFFICULTY_TEXT: Record<DrillDifficulty, string> = {
  easy: 'Easy · beginner words, a clue for each',
  normal: 'Normal · clues behind a hint',
  hard: 'Hard · no clues, lookalike choices',
};

type Running =
  | { kind: 'cards'; start: SessionStart }
  | { kind: 'writing'; start: WritingStart }
  | { kind: 'drill'; drill: DrillId | 'compounds' }
  | { kind: 'list'; listId: number; mode: ReviewMode; count: number };

/**
 * Review (docs/pc-reader.md 4.9): today's writing with the pen and both flashcard decks on the keyboard, from the
 * same queues as KanjiApp, and the ways to keep going (practice, more new, mixed review, tricky kanji).
 */
export function ReviewView() {
  const [running, setRunning] = useState<Running | null>(null);
  const exit = () => setRunning(null);
  if (running?.kind === 'cards') return <FlashcardSession start={running.start} onExit={exit} />;
  if (running?.kind === 'writing') return <WritingSession start={running.start} onExit={exit} />;
  if (running?.kind === 'list') return <ListReview listId={running.listId} mode={running.mode} count={running.count} onExit={exit} />;
  if (running?.kind === 'drill') {
    const Drill = { compounds: CompoundDrill, reading: ReadingDrill, listening: ListeningDrill, cloze: ClozeDrill, numbers: NumbersDrill }[running.drill];
    return <Drill onExit={exit} />;
  }
  return (
    <ReviewHub
      onCards={(start) => setRunning({ kind: 'cards', start })}
      onWrite={(start) => setRunning({ kind: 'writing', start })}
      onDrill={(drill) => setRunning({ kind: 'drill', drill })}
      onList={(listId, mode, count) => setRunning({ kind: 'list', listId, mode, count })}
    />
  );
}

interface Row {
  queue: Queue;
  key: 'w' | 'f' | 'm';
  title: string;
  detail: string;
  accent: 'indigo' | 'sage';
  start: () => void;
  practise: () => void;
  learnNew: () => void;
  newLabel: string;
}

function ReviewHub({
  onCards,
  onWrite,
  onDrill,
  onList,
}: {
  onCards: (start: SessionStart) => void;
  onWrite: (start: WritingStart) => void;
  onDrill: (drill: DrillId | 'compounds') => void;
  onList: (listId: number, mode: ReviewMode, count: number) => void;
}) {
  const changed = useDataStore((s) => s.changed);
  const hub = useLoad(loadHub);
  const ready = hub.state === 'ready' ? hub.value : null;
  const count = ready?.practiceCount ?? 10;
  const rows: Row[] = [
    {
      queue: 'writing',
      key: 'w',
      title: 'Writing',
      detail: 'With the pen, from memory',
      accent: 'indigo',
      start: () => onWrite({ kind: 'today' }),
      practise: () => onWrite({ kind: 'practice', count }),
      learnNew: () => onWrite({ kind: 'new' }),
      newLabel: `${EXTRA_NEW_KANJI} more new kanji`,
    },
    {
      queue: 'main',
      key: 'f',
      title: 'Flashcards',
      detail: 'Started kanji and the words made of them',
      accent: 'sage',
      start: () => onCards({ deck: 'main', kind: 'today' }),
      practise: () => onCards({ deck: 'main', kind: 'practice', count }),
      learnNew: () => onCards({ deck: 'main', kind: 'new' }),
      newLabel: `${EXTRA_NEW_CARDS} more new cards`,
    },
    {
      queue: 'mine',
      key: 'm',
      title: 'My words',
      detail: 'Words you picked, with their own daily limit',
      accent: 'sage',
      start: () => onCards({ deck: 'mine', kind: 'today' }),
      practise: () => onCards({ deck: 'mine', kind: 'practice', count }),
      learnNew: () => onCards({ deck: 'mine', kind: 'new' }),
      newLabel: `${EXTRA_NEW_CARDS} more new words`,
    },
  ];
  const left = (queue: Queue) => (ready ? ready.counts[queue].due + ready.counts[queue].fresh : 0);
  const mixTotal = ready ? ready.mixCounts.kanji + ready.mixCounts.verbs + ready.mixCounts.adjectives + ready.mixCounts.extras.reduce((a, b) => a + b, 0) : 0;
  const startMix = () => mixTotal > 0 && onCards({ deck: 'main', kind: 'mix' });
  const startProduction = () => ready?.canPractiseProduction && onCards({ deck: 'main', kind: 'practice', count, produce: true });
  const startTricky = () => ready && ready.tricky.length > 0 && onWrite({ kind: 'tricky' });

  const canDrill = (drill: (typeof DRILLS)[number]) => !drill.needsKanji || (ready?.started ?? 0) > 0;
  // The list review's choices, kept while the page is open: the first list with words, Meanings.
  const [listChoice, setListChoice] = useState<{ listId: number | null; mode: ReviewMode }>({ listId: null, mode: 'meaning' });
  const wordListsReady = ready ? ready.lists.filter((l) => l.wordCount > 0) : [];
  const reviewList = listChoice.listId ?? wordListsReady[0]?.id ?? null;
  const startList = () => reviewList !== null && onList(reviewList, listChoice.mode, count);

  // W, F, M start a queue (its practice once nothing is left), X the mixed review, E English → Japanese practice, T the tricky kanji, K R L C N a drill.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (!ready || event.ctrlKey || event.altKey || event.metaKey || target?.closest('input, textarea, select')) return;
      const k = event.key.toLowerCase();
      if (k === 'x') return void startMix();
      if (k === 'e') return void startProduction();
      if (k === 't') return void startTricky();
      if (k === 'v') return void startList();
      const drill = DRILLS.find((d) => d.key === k);
      if (drill) return void (canDrill(drill) && onDrill(drill.id));
      const row = rows.find((r) => r.key === k);
      if (!row) return;
      if (left(row.queue) > 0) row.start();
      else if (ready.canPractise[row.queue]) row.practise();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (hub.state === 'loading') return <p className="muted">Counting today’s reviews…</p>;
  if (hub.state === 'failed') return <p className="error">{hub.message}</p>;
  const { source, lists, counts, dueElsewhere, waiting, canPractise, canPractiseProduction, canLearnNew, forecast, stats, tricky, mix, mixCounts, difficulty } = hub.value;

  const writingLeft = left('writing');
  const cardsLeft = left('main') + left('mine');
  const started = stats.totalKanji - stats.newCount;
  const headline = reviewHeadline(writingLeft + cardsLeft, started);
  const sourceName = (s: WritingSource) =>
    s.kind === 'all' ? 'All kanji' : s.kind === 'jlpt' ? `JLPT N${s.level}` : (lists.find((l) => l.id === s.listId)?.name ?? 'a list');
  const save = (update: Promise<unknown>) => void update.then(changed);
  const setSource = (next: WritingSource) => save(updateWritingSettings({ source: next }));
  const setCount = (n: number) => save(updateUiSettings({ practiceCount: n }));
  const setMix = (changes: Partial<MixSettings>) => save(updateMixSettings(changes));
  const wordLists = lists.filter((l) => l.wordCount > 0);

  return (
    <div className="view review-hub">
      <header className="review-headline">
        <p className="headline-ja" lang="ja">
          {headline.ja}
        </p>
        <p className="muted">
          {writingLeft + cardsLeft > 0
            ? `${writingLeft + cardsLeft} to review today · about ${estimateMinutes(writingLeft, cardsLeft)} min`
            : headline.en}
          {waiting > 0 ? ` · ${waiting} more wait for tomorrow (daily limit)` : ''}
        </p>
      </header>

      <div className="review-grid">
        <section className="card queue">
          <table className="queue-table">
            <thead>
              <tr>
                <th>Today</th>
                <th>Due</th>
                <th>New</th>
                <th>Left</th>
                <th className="queue-count">
                  Practice rounds of{' '}
                  <input
                    type="number"
                    min={1}
                    max={PRACTICE_ROUND_MAX}
                    value={count}
                    aria-label="Items in a practice round"
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (Number.isInteger(n) && n >= 1 && n <= PRACTICE_ROUND_MAX) setCount(n);
                    }}
                  />
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const n = left(row.queue);
                return (
                  <tr key={row.key} className={`deck deck-${row.accent}`}>
                    <td>
                      <span className="queue-title">{row.title}</span>
                      <span className="muted queue-detail">{row.detail}</span>
                      {row.queue === 'writing' && (
                        <select
                          className="source-picker"
                          aria-label="Kanji come from"
                          value={encodeWritingSource(source)}
                          onChange={(e) => setSource(decodeWritingSource(e.target.value))}
                        >
                          <option value={encodeWritingSource({ kind: 'all' })}>From all kanji</option>
                          {([5, 4, 3, 2, 1] as const).map((level) => (
                            <option key={level} value={encodeWritingSource({ kind: 'jlpt', level })}>
                              From JLPT N{level}
                            </option>
                          ))}
                          {lists.map((list) => (
                            <option key={list.id} value={encodeWritingSource({ kind: 'list', listId: list.id })}>
                              From {list.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="queue-number">{counts[row.queue].due}</td>
                    <td className="queue-number">{counts[row.queue].fresh}</td>
                    <td className={`queue-number queue-left ${row.accent}-text`}>{n}</td>
                    <td className="queue-action">
                      {n > 0 ? (
                        <button className={`button ${row.accent}`} onClick={row.start}>
                          Review <kbd>{row.key.toUpperCase()}</kbd>
                        </button>
                      ) : (
                        <>
                          {canLearnNew[row.queue] && (
                            <button className="button outline small" onClick={row.learnNew}>
                              + {row.newLabel}
                            </button>
                          )}
                          {canPractise[row.queue] ? (
                            <button className="button outline" onClick={row.practise}>
                              Practice <kbd>{row.key.toUpperCase()}</kbd>
                            </button>
                          ) : (
                            <span className="muted">All done for today</span>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {dueElsewhere > 0 && (
            <p className="queue-note">
              {dueElsewhere} kanji {dueElsewhere === 1 ? 'is' : 'are'} due outside {sourceName(source)}.{' '}
              <button className="link" onClick={() => onWrite({ kind: 'dueElsewhere' })}>
                Review {dueElsewhere === 1 ? 'it' : 'them'} too
              </button>
            </p>
          )}
        </section>

        <section className="card review-side">
          <h2 className="section-title">Writing progress</h2>
          <Bars
            bars={stats.byLeitnerBox.map(({ box, count: n }) => ({
              key: String(box),
              label: leitnerName(box),
              value: n,
              color: `var(--box-${box})`,
            }))}
          />
          <h2 className="section-title">Cards due this week</h2>
          <Bars bars={forecast.map((day) => ({ key: day.date, label: dayLabel(day.date), value: day.count }))} />
        </section>

        <section className="practice-section">
          <div className="practice-head">
            <h2 className="section-title">Practice</h2>
            <div className="segmented" role="radiogroup" aria-label="Drill difficulty">
              {DRILL_DIFFICULTIES.map((level) => (
                <button
                  key={level}
                  role="radio"
                  aria-checked={level === difficulty}
                  className={level === difficulty ? 'on' : undefined}
                  title={DIFFICULTY_TEXT[level]}
                  onClick={() => save(updateDrillSettings({ difficulty: level }))}
                >
                  {level[0].toUpperCase() + level.slice(1)}
                </button>
              ))}
            </div>
            <span className="muted practice-difficulty">{DIFFICULTY_TEXT[difficulty]}</span>
          </div>
          <div className="drill-grid">
            {DRILLS.map((drill) => (
              <button key={drill.id} className={`card drill-tile tile-${drill.accent}`} disabled={!canDrill(drill)} onClick={() => onDrill(drill.id)}>
                <span className="drill-tile-title">
                  {drill.title} <kbd>{drill.key.toUpperCase()}</kbd>
                </span>
                <span className="muted">{canDrill(drill) ? drill.text : 'Start writing a few kanji first.'}</span>
              </button>
            ))}
          </div>
          <div className="practice-grid">
            <article className="card practice-tile tile-amber">
              <div className="tile-head">
                <h3>Mixed review</h3>
                <button className="button amber" disabled={mixTotal === 0} onClick={startMix}>
                  Start <kbd>X</kbd>
                </button>
              </div>
              <p className="muted">Kanji and words from your lists as flashcards together: due first, then new (they count toward today’s new cards), then practice.</p>
              <div className="mix-config">
                <MixKind label="Kanji" detail="started kanji" value={mix.kanji} ready={mixCounts.kanji} onChange={(n) => setMix({ kanji: n })} />
                <MixKind
                  label="Verbs"
                  value={mix.verbs}
                  ready={mixCounts.verbs}
                  onChange={(n) => setMix({ verbs: n })}
                  list={mix.verbListId}
                  lists={wordLists}
                  onList={(id) => setMix({ verbListId: id })}
                />
                <MixKind
                  label="Adjectives"
                  value={mix.adjectives}
                  ready={mixCounts.adjectives}
                  onChange={(n) => setMix({ adjectives: n })}
                  list={mix.adjectiveListId}
                  lists={wordLists}
                  onList={(id) => setMix({ adjectiveListId: id })}
                />
                {mix.extraLists.map((extra, index) => (
                  <MixKind
                    key={extra.listId}
                    label={wordLists.find((l) => l.id === extra.listId)?.name ?? 'List'}
                    detail="all its words"
                    value={extra.count}
                    ready={mixCounts.extras[index] ?? 0}
                    onChange={(n) => setMix({ extraLists: mix.extraLists.map((e, i) => (i === index ? { ...e, count: n } : e)) })}
                    onRemove={() => setMix({ extraLists: mix.extraLists.filter((_, i) => i !== index) })}
                  />
                ))}
                {mix.extraLists.length < MIX_EXTRA_LISTS_MAX && wordLists.some((l) => !mix.extraLists.some((e) => e.listId === l.id)) ? (
                  <select
                    className="source-picker"
                    value=""
                    aria-label="Add a list to the mixed review"
                    onChange={(e) => e.target.value && setMix({ extraLists: [...mix.extraLists, { listId: Number(e.target.value), count: 5 }] })}
                  >
                    <option value="">Add a list…</option>
                    {wordLists
                      .filter((l) => !mix.extraLists.some((e) => e.listId === l.id))
                      .map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                  </select>
                ) : null}
              </div>
            </article>

            <article className="card practice-tile tile-sage">
              <div className="tile-head">
                <h3>English → Japanese</h3>
                <button className="button sage" disabled={!canPractiseProduction} onClick={startProduction}>
                  Start <kbd>E</kbd>
                </button>
              </div>
              <p className="muted">
                Say the word in Japanese from its meaning. Words you have read for a week or more, the weakest first: an extra review that does not use up today’s limits.
              </p>
            </article>

            <article className="card practice-tile tile-sage">
              <div className="tile-head">
                <h3>A list's words</h3>
                <button className="button sage" disabled={reviewList === null} onClick={startList}>
                  Start <kbd>V</kbd>
                </button>
              </div>
              <p className="muted">Self-graded practice: what each word means and how it is read, or one of its forms.</p>
              {wordLists.length === 0 ? (
                <p className="muted">Lists with words show here: add course lists or import a word file in Lists.</p>
              ) : (
                <div className="list-review-config">
                  <select
                    className="source-picker"
                    aria-label="List to review"
                    value={reviewList ?? ''}
                    onChange={(e) => setListChoice((c) => ({ ...c, listId: Number(e.target.value) }))}
                  >
                    {wordLists.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} · {l.wordCount} words
                      </option>
                    ))}
                  </select>
                  <div className="segmented" role="radiogroup" aria-label="What to review">
                    {(['meaning', 'forms'] as const).map((m) => (
                      <button
                        key={m}
                        role="radio"
                        aria-checked={listChoice.mode === m}
                        className={listChoice.mode === m ? 'on' : undefined}
                        onClick={() => setListChoice((c) => ({ ...c, mode: m }))}
                      >
                        {m === 'meaning' ? 'Meanings' : 'Forms'}
                      </button>
                    ))}
                  </div>
                  <span className="muted">{count} words a round, picked at random</span>
                </div>
              )}
            </article>

            <article className="card practice-tile tile-amber">
              <div className="tile-head">
                <h3>Tricky kanji</h3>
                <button className="button amber" disabled={tricky.length === 0} onClick={startTricky}>
                  Practise <kbd>T</kbd>
                </button>
              </div>
              {tricky.length === 0 ? (
                <p className="muted">None right now: no kanji keeps slipping away.</p>
              ) : (
                <>
                  <p className="muted">
                    {tricky.length} kanji missed a few times while still new. A writing round of them, logged as practice.
                  </p>
                  <div className="tricky-grid">
                    {tricky.slice(0, 16).map((k) => (
                      <button
                        key={k.id}
                        className="tricky-kanji"
                        lang="ja"
                        title={`${k.meanings[0] ?? ''} · missed ${k.misses}×`}
                        onClick={() => navigate({ section: 'kanji', literal: k.literal })}
                      >
                        {k.literal}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </article>

            {ready && ready.slipping > 0 && (
              <article className="card practice-tile tile-amber">
                <div className="tile-head">
                  <h3>Keeps slipping</h3>
                  <button className="button amber" onClick={() => onCards({ deck: 'main', kind: 'slipping' })}>
                    Review
                  </button>
                </div>
                <p className="muted">
                  {ready.slipping} card{ready.slipping === 1 ? '' : 's'} forgotten again and again. Their backs show your note to
                  edit and what they get mixed up with. Due ones are rated as usual, the rest as practice.
                </p>
              </article>
            )}
          </div>
        </section>
      </div>

      <p className="keys-line muted">
        <kbd>Space</kbd> answer / reveal · <kbd>1</kbd>–<kbd>4</kbd> rate · <kbd>U</kbd> undo · <kbd>P</kbd> hear it · <kbd>F</kbd>{' '}
        furigana · writing: <kbd>1</kbd> fail <kbd>3</kbd> pass <kbd>O</kbd> outline <kbd>R</kbd> stroke order <kbd>⌫</kbd> undo a
        stroke · <kbd>Esc</kbd> end
      </p>
    </div>
  );
}

/** One kind of the mixed review: how many, from which list (verbs and adjectives), and how many there are now. */
function MixKind({
  label,
  detail,
  value,
  ready,
  onChange,
  list,
  lists,
  onList,
  onRemove,
}: {
  label: string;
  detail?: string;
  value: number;
  ready: number;
  onChange: (n: number) => void;
  list?: number | null;
  lists?: CustomList[];
  onList?: (id: number | null) => void;
  onRemove?: () => void;
}) {
  return (
    <div className="mix-kind">
      <span className="mix-label">{label}</span>
      <input
        type="number"
        min={0}
        max={MIX_KIND_MAX}
        value={value}
        aria-label={`${label} in a mixed review`}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isInteger(n) && n >= 0 && n <= MIX_KIND_MAX) onChange(n);
        }}
      />
      {lists && onList ? (
        <select className="source-picker" value={list ?? ''} aria-label={`${label} from`} onChange={(e) => onList(e.target.value ? Number(e.target.value) : null)}>
          <option value="">Pick a list…</option>
          {lists.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      ) : (
        <span className="muted">{detail}</span>
      )}
      <span className="muted mix-ready">{ready} ready</span>
      {onRemove ? (
        <button className="button ghost" onClick={onRemove} aria-label={`Remove ${label} from the mixed review`}>
          ✕
        </button>
      ) : null}
    </div>
  );
}
