import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import {
  flashcardScheduling,
  flashcardSeed,
  storedKind,
  getExtraNewFlashcards,
  getFlashcardForecast,
  getMixedFlashcards,
  getMixSettings,
  getSlippingCards,
  getFlashcardPracticeQueue,
  getProductionPracticeQueue,
  getFlashcardQueue,
  getFlashcardSettings,
  recordFlashcardReview,
  undoFlashcardReview,
} from '@/services/db/flashcards';
import { hasPriorityLists } from '@/services/db/practiceSource';
import { getUiSettings, updateUiSettings } from '@/services/db/settings';
import { formatInterval } from '@/services/srs/dates';
import { previewIntervals, RATING_LABELS, RATINGS, type Rating, type SchedulerOptions } from '@/services/srs/fsrs';
import {
  cardStyle,
  EXTRA_NEW_CARDS,
  PRACTICE_ROUND_MAX,
  SLIP_LAPSES,
  type Flashcard,
  type CardStyle,
  type FlashcardDeck,
  type FlashcardSettings,
  type ForecastDay,
} from '@/types/review';
import { feedbackPhrase, sessionStamp, type Phrase } from '@/utils/encouragement';
import { mixGroups, orderMix } from '@/utils/mixedReview';

import { speakAutomatically, speakJapanese } from '../../speech';
import { Bars, dayLabel } from '../../ui/Bars';
import { useDataStore } from '../dataStore';
import { CardBack, CardFront, frontQuestion } from './CardFaces';
import { loadCardDetails, spokenText, type CardDetails } from './cardDetails';
import { SlippingStrip } from './SlippingStrip';
import {
  cardKey,
  cardsAhead,
  cardsLeft,
  currentCard,
  isFinished,
  isPractice,
  meet,
  rated,
  ratingForKey,
  reveal,
  startRound,
  summary,
  twoButtons,
  undone,
  type Round,
} from './session';
import { holdLinkSync } from '../../link/hold';
import { PageHeader } from '../../ui/PageHeader';

/**
 * What a session starts with: today's cards of a deck, a practice round, new cards past the daily limit, or the
 * mixed review (kanji + verbs + adjectives, each kind due first, then new, then practice; graded cards first).
 */
export type SessionStart =
  | { deck: FlashcardDeck; kind: 'today' }
  // `produce`: English -> Japanese practice, the production cards of both decks (`deck` is not used then).
  | { deck: FlashcardDeck; kind: 'practice'; count: number; produce?: boolean }
  | { deck: FlashcardDeck; kind: 'new' }
  | { deck: 'main'; kind: 'mix' }
  | { deck: 'main'; kind: 'slipping' };

async function loadCards(start: SessionStart, seen: string[]): Promise<Flashcard[]> {
  const settings = await getFlashcardSettings();
  if (start.kind === 'practice') {
    return start.produce
      ? getProductionPracticeQueue(seen, start.count, new Date(), 'all')
      : getFlashcardPracticeQueue(seen, start.count, new Date(), start.deck);
  }
  if (start.kind === 'new') return getExtraNewFlashcards(settings, EXTRA_NEW_CARDS, new Date(), start.deck);
  if (start.kind === 'mix') return orderMix(mixGroups(await getMixedFlashcards(await getMixSettings())));
  if (start.kind === 'slipping') return getSlippingCards();
  const queue = await getFlashcardQueue(settings, new Date(), start.deck);
  return [...queue.due, ...queue.fresh];
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * A flashcard session for the keyboard (docs/pc-reader.md 4.9): Space shows the back, 1-4 rate, U undoes the last
 * rating, P plays the sound, F shows the reading on the front, Esc ends. Every rating is saved at once, as on the
 * phone, with the same FSRS queues and rules.
 */
export function FlashcardSession({ start, onExit }: { start: SessionStart; onExit: () => void }) {
  // A link sync from KanjiApp waits until this session ends (the phone's holdSync).
  useEffect(() => holdLinkSync(), []);
  const changed = useDataStore((s) => s.changed);
  // The round running now: `start`, then whatever the summary started (practice, more new, the other deck).
  const [running, setRunning] = useState(start);
  const [round, setRound] = useState<Round | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);
  const [seen, setSeen] = useState<string[]>([]);
  const [settings, setSettings] = useState<FlashcardSettings | null>(null);
  const [display, setDisplay] = useState({ politeVerbs: true, cardFrontReading: false });
  const [scheduling, setScheduling] = useState<SchedulerOptions>({});
  const [productionScheduling, setProductionScheduling] = useState<SchedulerOptions>({});
  // Each card's back by `cardKey`: the current card's and the next one's, loaded ahead.
  const [details, setDetails] = useState<Map<string, CardDetails | null>>(new Map());
  const requested = useRef(new Set<string>());
  const [hint, setHint] = useState(false);
  const [burst, setBurst] = useState<{ phrase: Phrase; passed: boolean; n: number } | null>(null);
  const [combo, setCombo] = useState(0);
  const saving = useRef(false);
  const shownAt = useRef(Date.now());

  const begin = useCallback((next: SessionStart, already: string[]) => {
    setRunning(next);
    setRound(null);
    setEnded(false);
    loadCards(next, already).then(
      (cards) => {
        setSeen([...already, ...cards.map(cardKey)]);
        setRound(startRound(cards, next.kind === 'practice' ? 'practice' : 'review'));
      },
      (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
    );
  }, []);

  useEffect(() => {
    begin(start, []);
    void Promise.all([getFlashcardSettings(), getUiSettings(), flashcardScheduling(), flashcardScheduling('wordprod')]).then(([cards, ui, options, produceOptions]) => {
      setSettings(cards);
      setDisplay({ politeVerbs: ui.politeVerbs, cardFrontReading: ui.cardFrontReading });
      setScheduling(options);
      setProductionScheduling(produceOptions);
    });
  }, [start, begin]);

  const card = round && !ended ? currentCard(round) : null;
  const key = card ? `${cardKey(card)}#${round?.index}` : null;
  const loaded = card ? (details.get(cardKey(card)) ?? null) : null;
  const style = card && settings && !card.intro ? cardStyle(card, settings) : 'read';
  const spoken = card ? spokenText(card, loaded, display.politeVerbs) : null;
  const showBack = Boolean(card && (round?.showBack || card.intro));

  // Each card starts its own timer.
  useEffect(() => {
    if (!key) return;
    shownAt.current = Date.now();
    setHint(false);
  }, [key]);

  // The card's details, and the next card's ahead of time, so a back shows at once (as WritingSession does).
  useEffect(() => {
    if (!round || ended) return;
    for (const ahead of cardsAhead(round)) {
      const id = cardKey(ahead);
      if (requested.current.has(id)) continue;
      requested.current.add(id);
      loadCardDetails(ahead).then(
        (value) => setDetails((map) => new Map(map).set(id, value)),
        () => setDetails((map) => new Map(map).set(id, null)),
      );
    }
  }, [round, ended]);

  // A listening card speaks as it appears; any card says its reading when its back shows (unless auto-play is off).
  useEffect(() => {
    if (!spoken) return;
    if (showBack) speakAutomatically(spoken);
    else if (style === 'listen') void speakJapanese(spoken);
  }, [showBack, style, spoken]);

  const rate = useCallback(
    async (rating: Rating) => {
      if (!round || !card || saving.current) return;
      saving.current = true;
      try {
        const result = await recordFlashcardReview(card.kind, card.refId, rating, {
          durationMs: Date.now() - shownAt.current,
          practice: isPractice(round, card),
          produce: card.produce,
          style,
        });
        const passed = rating !== 'again';
        setBurst((b) => ({ phrase: feedbackPhrase(passed, (b?.n ?? 0) + 1), passed, n: (b?.n ?? 0) + 1 }));
        setCombo((c) => (passed ? c + 1 : 0));
        setRound(rated(round, rating, result));
        changed();
      } catch (e) {
        setError(`This review couldn't be saved: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        saving.current = false;
      }
    },
    [round, card, style, changed],
  );

  const undo = useCallback(async () => {
    if (!round || saving.current) return;
    const back = undone(round);
    if (!back) return;
    saving.current = true;
    try {
      await undoFlashcardReview(back.undo);
      setRound(back.round);
      setEnded(false);
      setCombo(0);
      setBurst(null);
      changed();
    } catch (e) {
      setError(`The review couldn't be taken back: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      saving.current = false;
    }
  }, [round, changed]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing || isTyping(event.target) || !round) return;
      const k = event.key.toLowerCase();
      if (k === 'u') return void undo();
      if (!card) return;
      if (k === 'escape') return setEnded(true);
      if (k === 'p' && spoken) return void speakJapanese(spoken);
      if (k === ' ') {
        event.preventDefault();
        // A button focused by a click would act on the same key too.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        if (card.intro) setRound(meet(round));
        else if (!round.showBack) setRound(reveal(round));
        return;
      }
      const rating = round.showBack && !card.intro ? ratingForKey(event.key, twoButtons(round, card)) : null;
      if (rating) void rate(rating);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [round, card, spoken, rate, undo]);

  if (error) {
    return (
      <div className="view">
        <p className="error">{error}</p>
        <div>
          <button className="button outline" onClick={onExit}>
            Back to Review
          </button>
        </div>
      </div>
    );
  }
  if (!round) return <p className="muted">Getting the cards…</p>;
  if (!card || isFinished(round)) {
    return (
      <Summary
        start={running}
        round={round}
        seen={seen}
        canUndo={round.undoable.length > 0}
        onUndo={() => void undo()}
        onNext={(next) => begin(next, seen)}
        onExit={onExit}
      />
    );
  }

  const practice = isPractice(round, card);
  const forgotOrFine = twoButtons(round, card);
  const intervals = previewIntervals(card.memory, new Date(), {
    ...(card.produce ? productionScheduling : scheduling),
    seed: flashcardSeed(storedKind(card.kind, card.produce), card.refId),
  });
  const label = card.intro ? 'New' : practice ? 'Practice' : running.deck === 'mine' ? 'My words' : 'Kanji';

  return (
    <div className="session">
      <header className="session-header">
        <span className="muted">
          {label} · {round.index + 1} / {round.cards.length}
        </span>
        {combo >= 3 && <span className="combo">{combo} in a row</span>}
        {burst && (
          <span key={burst.n} className={`burst ${burst.passed ? 'pass' : 'miss'}`} lang="ja" title={burst.phrase.en}>
            {burst.phrase.ja}
          </span>
        )}
        <button className="link" onClick={() => setEnded(true)}>
          End (Esc)
        </button>
      </header>

      <SplitCard
        id={key}
        card={card}
        style={style}
        spoken={spoken}
        showBack={showBack}
        loaded={loaded}
        failed={!loaded && details.has(cardKey(card))}
        politeVerbs={display.politeVerbs}
        frontReading={display.cardFrontReading}
        hint={hint}
        onHint={() => setHint((on) => !on)}
        onReveal={() => setRound(reveal(round))}
      >
        <footer className="rate-bar">
          {card.intro ? (
            <>
              <p className="rate-bar-note muted">New {card.kind}. It comes back in a few cards.</p>
              <button className="rate-cell rate-meet" onClick={() => setRound(meet(round))}>
                <span className="rate-cell-label">
                  <kbd>Space</kbd> Got it
                </span>
              </button>
            </>
          ) : !showBack ? (
            <button className="rate-cell rate-reveal" onClick={() => setRound(reveal(round))}>
              <span className="rate-cell-label">
                <kbd>Space</kbd> Show the answer
              </span>
            </button>
          ) : forgotOrFine ? (
            <>
              <RateButton rating="again" label={RATING_LABELS.again} detail="back in this round" keyLabel="1" onRate={rate} />
              <RateButton rating="good" label={RATING_LABELS.good} detail={intervalText(intervals.good)} keyLabel="3" onRate={rate} />
            </>
          ) : (
            RATINGS.map((rating, index) => (
              <RateButton
                key={rating}
                rating={rating}
                label={RATING_LABELS[rating]}
                detail={rating === 'again' ? 'back in this round' : intervalText(intervals[rating])}
                keyLabel={String(index + 1)}
                onRate={rate}
              />
            ))
          )}
        </footer>
      </SplitCard>
      <p className="session-foot muted">
        {round.undoable.length > 0 && (
          <button className="link" onClick={() => void undo()}>
            <kbd>U</kbd> undo the last rating
          </button>
        )}
      </p>
    </div>
  );
}

/**
 * One card: the question, the answer beside it once shown, and the bar under both. Its frame keeps one height, so the
 * question and the bar stay where they are from front to back to the next card; a long answer scrolls on its own. The
 * front's markup holds nothing of the answer.
 */
export function SplitCard({
  id,
  card,
  style,
  spoken,
  showBack,
  loaded,
  failed,
  politeVerbs,
  frontReading,
  hint,
  onHint,
  onReveal,
  children,
}: {
  /** This showing of the card: its two halves are new for the next, and scrolled to the top. */
  id: string | null;
  card: Flashcard;
  style: CardStyle;
  spoken: string | null;
  showBack: boolean;
  loaded: CardDetails | null;
  failed: boolean;
  politeVerbs: boolean;
  /** "Reading on card fronts" is on. */
  frontReading: boolean;
  /** The reading was asked for on this card. */
  hint: boolean;
  onHint: () => void;
  onReveal: () => void;
  /** The bar along the bottom. */
  children?: ReactNode;
}) {
  const slipping = (card.memory?.lapses ?? 0) >= SLIP_LAPSES;
  return (
    <div className="split-card card">
      <section key={`q${id}`} className="split-question">
        <CardFront
          card={card}
          style={style}
          spoken={spoken}
          showReading={(hint || frontReading || showBack) && style === 'read'}
          politeVerbs={politeVerbs}
          example={loaded?.kind === 'word' ? loaded.example : null}
        />
        {/* Kept on the back, empty, so the question doesn't move. */}
        <p className="hint-keys">
          {!showBack && style === 'read' && !frontReading && (
            <button className={`hint-key${hint ? ' on' : ''}`} onClick={onHint}>
              <span lang="ja">ふりがな</span>
            </button>
          )}
          {!showBack && spoken && (
            <button className="hint-key" onClick={() => void speakJapanese(spoken)}>
              <kbd>P</kbd> hear it
            </button>
          )}
        </p>
      </section>
      <section key={`a${id}`} className="split-answer" aria-label="Answer" tabIndex={showBack ? 0 : undefined}>
        {showBack ? (
          loaded ? (
            <>
              {slipping && <SlippingStrip lapses={card.memory?.lapses ?? 0} details={loaded} />}
              <CardBack details={loaded} politeVerbs={politeVerbs} hideNote={slipping} />
            </>
          ) : failed ? (
            <p className="error">This card could not be loaded.</p>
          ) : (
            <p className="muted">Loading…</p>
          )
        ) : (
          <button className="reveal-area" onClick={onReveal}>
            <span>{frontQuestion(card, style)}</span>
            <span className="muted">
              <kbd>Space</kbd> show the answer
            </span>
          </button>
        )}
      </section>
      {children}
    </div>
  );
}

/** When a rating brings the card back, in words: there is room for them on a PC. */
function intervalText(days: number): string {
  if (days <= 0) return 'again today';
  if (days === 1) return 'tomorrow';
  if (days < 14) return `in ${days} days`;
  if (days < 60) return `in ${Math.round(days / 7)} weeks`;
  if (days < 365) return `in ${Math.round(days / 30)} months`;
  return `in ${formatInterval(days)}`;
}

/** One cell of the rating bar: the key, the rating in its colour, and when the card comes back. */
function RateButton({
  rating,
  label,
  detail,
  keyLabel,
  onRate,
}: {
  rating: Rating;
  label: string;
  detail: string;
  keyLabel: string;
  onRate: (rating: Rating) => void;
}) {
  return (
    <button className={`rate-cell rate-${rating}`} onClick={() => onRate(rating)}>
      <span className="rate-cell-label">
        <kbd>{keyLabel}</kbd> {label}
      </span>
      <span className="rate-cell-detail">{detail}</span>
    </button>
  );
}

/** The end of a round: how it went, the next days' load, and ways to keep going, as on the phone. */
function Summary({
  start,
  round,
  seen,
  canUndo,
  onUndo,
  onNext,
  onExit,
}: {
  start: SessionStart;
  round: Round;
  seen: string[];
  canUndo: boolean;
  onUndo: () => void;
  onNext: (next: SessionStart) => void;
  onExit: () => void;
}) {
  const { reviewed, remembered } = summary(round);
  const stamp = sessionStamp(remembered, reviewed);
  // Ended with Esc before the round was through: those cards stay due.
  const left = cardsLeft(round);
  const [forecast, setForecast] = useState<ForecastDay[]>([]);
  // `listsFirst`: practice takes the lists picked in Review settings first (the shared queue's order for a deck).
  const [extras, setExtras] = useState<{ practice: boolean; fresh: boolean; myWords: number; listsFirst: boolean } | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const produce = start.kind === 'practice' && start.produce === true;

  useEffect(() => {
    let active = true;
    // A mixed review or the slipping cards end there, as on the phone: the keep-going choices are on the Review page.
    if (start.kind === 'mix' || start.kind === 'slipping') return;
    void (async () => {
      const settings = await getFlashcardSettings();
      const [days, practice, fresh, mine, ui, listsFirst] = await Promise.all([
        getFlashcardForecast(7),
        produce ? getProductionPracticeQueue(seen, 1, new Date(), 'all') : getFlashcardPracticeQueue(seen, 1, new Date(), start.deck),
        produce ? [] : getExtraNewFlashcards(settings, 1, new Date(), start.deck),
        !produce && start.deck === 'main' ? getFlashcardQueue(settings, new Date(), 'mine') : null,
        getUiSettings(),
        produce ? false : hasPriorityLists(settings.priorityLists),
      ]);
      if (!active) return;
      setForecast(days);
      setExtras({
        practice: practice.length > 0,
        fresh: fresh.length > 0,
        myWords: mine ? mine.due.length + mine.fresh.length : 0,
        listsFirst,
      });
      setCount(ui.practiceCount);
    })();
    return () => {
      active = false;
    };
  }, [seen, start.deck, start.kind, produce]);

  const practise = () => {
    if (!count) return;
    void updateUiSettings({ practiceCount: count });
    onNext({ deck: start.deck, kind: 'practice', count, ...(produce ? { produce: true } : {}) });
  };
  const practiceRound = round.mode === 'practice';

  return (
    <div className="view summary">
      <PageHeader
        title={
          left > 0
            ? 'Stopped for now'
            : reviewed === 0
            ? practiceRound
              ? 'Nothing to practise'
              : start.kind === 'slipping'
                ? 'Nothing keeps slipping'
                : start.kind === 'mix'
                ? 'Nothing to mix yet'
                : start.deck === 'mine'
                ? 'No words due'
                : 'No kanji due'
            : practiceRound
              ? 'Practice complete'
              : start.kind === 'slipping'
                ? 'Slipping cards reviewed'
                : start.kind === 'mix'
                ? 'Mixed review complete'
                : 'Session complete'
        }
      />
      {stamp && (
        <p className="stamp" lang="ja" title={stamp.en}>
          {stamp.ja}
        </p>
      )}
      {left > 0 && (
        <p className="muted">
          {left} card{left === 1 ? '' : 's'} left · {practiceRound ? 'practise any time' : 'still due today'}
        </p>
      )}
      {reviewed > 0 ? (
        <p className="summary-counts">
          <span>
            <strong>{reviewed}</strong> reviewed
          </span>
          <span>
            <strong className="sage">{Math.round((remembered / reviewed) * 100)}%</strong> remembered
          </span>
        </p>
      ) : left > 0 || (!practiceRound && start.kind === 'slipping') ? null : (
        <p className="muted">
          {practiceRound
            ? produce
              ? 'Cards appear once a word’s reading card has held for a week.'
              : 'Every card that isn’t due is practised.'
            : start.kind === 'mix'
              ? 'Needs started kanji, or a list of verbs or adjectives.'
              : 'Nothing is due and today’s new cards are done.'}
        </p>
      )}
      {forecast.length > 0 && (
        <section className="card forecast">
          <h2 className="section-title">Due in the next 7 days</h2>
          <Bars bars={forecast.map((day) => ({ key: day.date, label: dayLabel(day.date), value: day.count }))} />
        </section>
      )}
      <div className="keep-going">
        {left > 0 && (
          <button className="button" onClick={() => onNext(start)}>
            Carry on · {left} left
          </button>
        )}
        {extras && extras.myWords > 0 && (
          <button className="button outline" onClick={() => onNext({ deck: 'mine', kind: 'today' })}>
            My words · {extras.myWords} waiting
          </button>
        )}
        {extras?.practice && count !== null && (
          <span className="practice-more">
            <button className="button outline" onClick={practise}>
              Practice more
            </button>
            <input
              type="number"
              min={1}
              max={PRACTICE_ROUND_MAX}
              value={count}
              aria-label="Cards in a practice round"
              onChange={(e) => setCount(Math.min(PRACTICE_ROUND_MAX, Math.max(1, Number(e.target.value) || 1)))}
            />
            <span className="muted">{extras.listsFirst ? 'lists first, then weakest' : 'weakest first'}</span>
          </span>
        )}
        {extras?.fresh && (
          <button className="button outline" onClick={() => onNext({ deck: start.deck, kind: 'new' })}>
            Learn {EXTRA_NEW_CARDS} more new cards
          </button>
        )}
      </div>
      <div className="keep-going">
        <button className={`button${left > 0 ? ' outline' : ''}`} onClick={onExit}>
          Done
        </button>
        {canUndo && (
          <button className="link" onClick={onUndo}>
            Undo the last rating <kbd>U</kbd>
          </button>
        )}
      </div>
    </div>
  );
}
