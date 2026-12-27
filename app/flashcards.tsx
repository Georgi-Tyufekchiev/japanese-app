import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Grid3x3 } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionBar } from '@/components/ActionBar';
import { CardVoice } from '@/components/CardVoice';
import { DistributionBars } from '@/components/DistributionBars';
import { FeedbackBurst, nextBurst, type Burst } from '@/components/Celebrate';
import { DrillSummary } from '@/components/DrillSummary';
import { PracticeHeader } from '@/components/drills/PracticeHeader';
import { FilledButton, type ButtonTone } from '@/components/FilledButton';
import { FlashcardBack, FlashcardFront, frontQuestion } from '@/components/FlashcardContent';
import { GuideBar } from '@/components/guide/GuideBar';
import { GuideStepDone } from '@/components/guide/StepEnd';
import { useGuideStep } from '@/components/guide/thread';
import { KeepGoing, type KeepGoingOption } from '@/components/KeepGoing';
import { PracticeCountSheet } from '@/components/PracticeCountSheet';
import { Section } from '@/components/Section';
import { EmptyView, LoadingView } from '@/components/StateView';
import { MaxScale, ReadingColumn, Spacing, TextStyles } from '@/constants/theme';
import { useLearningSession } from '@/hooks/useLearningSession';
import { useArrivalGuard } from '@/hooks/useArrivalGuard';
import { useTheme } from '@/hooks/useTheme';
import {
  countFlashcardPractice,
  flashcardDay,
  getExtraNewFlashcards,
  getFlashcardForecast,
  getFlashcardPracticeQueue,
  getProductionPracticeQueue,
  getFlashcardQueue,
  flashcardScheduling,
  flashcardSeed,
  storedKind,
  getFlashcardSettings,
  getSlippingCards,
  getSpeechSettings,
  getWritingQueue,
  hasPriorityLists,
  getUiSettings,
  recordFlashcardReview,
} from '@/services/db';
import { getGuide, updateGuideDay } from '@/services/db/guide';
import { formatInterval } from '@/services/srs/dates';
import { previewIntervals, ratedOnDay, RATING_LABELS, RATINGS, type Rating, type SchedulerOptions } from '@/services/srs/fsrs';
import {
  cardStyle,
  EXTRA_NEW_CARDS,
  PRACTICE_ROUND,
  PRACTICE_ROUND_MAX,
  type CardStyle,
  type Flashcard,
  type FlashcardDeck,
  type FlashcardSettings,
  type ForecastDay,
} from '@/types/review';
import { useDisplayStore } from '@/store/displayStore';
import { cardVoiceTarget } from '@/utils/cardVoice';
import { GUIDE_BUDGETS, type GuideDay } from '@/utils/guide';
import { sessionProgress, withIntroductions } from '@/utils/introductions';
import { holdSync } from '@/services/sync';
import { deviceEngine, prepareRecognition, voiceAvailability } from '@/services/voice';

type Phase = 'loading' | 'error' | 'reviewing' | 'done';
/** review: today's due and new cards, rated with FSRS. practice: extra rounds afterwards. */
type Mode = 'review' | 'practice';

/** A card in this round: a word's English -> Japanese card is a card of its own. */
const cardKey = (card: Flashcard) => `${card.kind}:${card.refId}${card.produce ? ':produce' : ''}`;

/**
 * The guided session's cards: due ones only, as many as are left of its share, a kanji and a word of My words in turn
 * (one running out, the other fills). A kanji whose writing is also due today comes after the other kanji: its writing
 * is the better test.
 */
async function guideCards(): Promise<Flashcard[]> {
  const day = (await getGuide()).day;
  if (!day) return [];
  const settings = await getFlashcardSettings();
  const now = new Date();
  const [kanji, mine, writing] = await Promise.all([
    getFlashcardQueue(settings, now, 'main'),
    getFlashcardQueue(settings, now, 'mine'),
    getWritingQueue({ kind: 'all' }, 0, now.toISOString()),
  ]);
  const left = GUIDE_BUDGETS[day.length].cards - day.remembered.filter((k) => k.startsWith('c:')).length;
  const toDo = (cards: Flashcard[]) => cards.filter((c) => !day.remembered.includes(`c:${cardKey(c)}`));
  const toWrite = new Set(writing.due.map((k) => k.id));
  const decks = [[...toDo(kanji.due)].sort((a, b) => Number(toWrite.has(a.refId)) - Number(toWrite.has(b.refId))), toDo(mine.due)];
  const inTurn = Array.from({ length: Math.max(...decks.map((d) => d.length)) }, (_, i) => decks.flatMap((d) => d.slice(i, i + 1))).flat();
  return inTurn.slice(0, Math.max(0, left));
}

const remembered = (day: GuideDay): string | null => (day.remembered.length > 0 ? `${day.remembered.length} reviewed` : null);

/** The longest rating label (Instant) at the standard text size: where four no longer fit it, they go two by two. */
const RATING_LABEL_WIDTH = 60;
const SHORT_SCREEN = 700;

/** The colour of each rating, as in Onigi Reader. */
const RATING_TONES: Record<Rating, ButtonTone> = { again: 'miss', hard: 'guide', good: 'pass', easy: 'primary' };
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function msSince(start: number): number {
  return Date.now() - start;
}

/** "Tue 22" from a local YYYY-MM-DD date. */
function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]} ${d}`;
}

/**
 * FSRS flashcard session: recall the readings and meaning of a kanji or word, reveal the answer and
 * rate it. Each rating is saved immediately. When the day's cards are done, the summary offers practice
 * rounds (`?mode=practice` starts with one) and more new cards than the daily limit.
 */
export default function FlashcardSessionScreen() {
  // A sync from the other device waits until this session ends.
  useEffect(() => holdSync(), []);
  const params = useLocalSearchParams<{ mode?: string; count?: string; deck?: string; slipping?: string; produce?: string; guide?: string }>();
  // The guided session's Remember (docs/guided-session.md).
  const inGuide = params.guide === '1';
  const guide = useGuideStep('remember', inGuide);
  // The cards that keep slipping (Review tab): due ones rated as usual, the others as practice.
  const isSlipping = params.slipping === '1';
  // English -> Japanese practice (Review tab, with `mode=practice`): only the production cards, both decks.
  const isProduce = params.produce === '1' && params.mode === 'practice';
  // The Words queue (`?deck=mine`): My words, a deck of their own; without it, the Kanji queue (kanji cards only).
  const deck: FlashcardDeck = params.deck === 'mine' ? 'mine' : 'main';
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const stack = RATING_LABEL_WIDTH * fontScale > (width - Spacing.md * 2 - Spacing.sm * 3) / 4 - 6;

  const [phase, setPhase] = useState<Phase>('loading');
  const [mode, setMode] = useState<Mode>(params.mode === 'practice' ? 'practice' : 'review');
  // Every card shown this session, so each practice round brings different ones.
  const [seen, setSeen] = useState<string[]>([]);
  // On the summary: what else there is (practice, new cards past the limit, My words waiting after the main deck).
  // `listsFirst`: practice takes the lists picked in Review settings first.
  // `practice`: how many cards another practice round could hold.
  const [extras, setExtras] = useState<{ practice: number; fresh: boolean; myWords: number; listsFirst: boolean } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [index, setIndex] = useState(0);
  const [showBack, setShowBack] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [choosingCount, setChoosingCount] = useState(false);
  const [forecast, setForecast] = useState<ForecastDay[]>([]);
  // When the current card appeared, for the review's duration.
  const shownAt = useRef(0);
  // Listening / production cards on or off (how word card fronts take turns).
  const [cardStyles, setStyles] = useState<Pick<FlashcardSettings, 'listeningCards'>>({
    listeningCards: false,
  });
  // Retention and parameters, for the intervals shown on the buttons.
  const [scheduling, setScheduling] = useState<SchedulerOptions>({});
  const [productionScheduling, setProductionScheduling] = useState<SchedulerOptions>({});
  // Cards rated at least once this round (a card marked Again comes back later in the round).
  const [rated, setRated] = useState<ReadonlySet<string>>(new Set());
  // Cards answered aloud (docs/speaking.md 2): the `speech` setting, where this build recognises speech.
  const [aloud, setAloud] = useState(false);
  const [engine] = useState(deviceEngine);
  // What was heard on the card shown (its key and place), the back's first line.
  const [heard, setHeard] = useState<{ at: string; line: string } | null>(null);
  const readingOnFront = useDisplayStore((s) => s.cardFrontReading);

  const startRound = useCallback((next: Flashcard[], nextMode: Mode) => {
    setSeen((keys) => [...keys, ...next.map(cardKey)]);
    setExtras(null);
    setMode(nextMode);
    // A new card is introduced first (both sides, no rating) and tested a few cards later. Not a kanji: a kanji
    // card is only made for a kanji already started in writing, so it isn't new to the learner.
    setCards(withIntroductions(next, (c) => c.isNew && c.kind !== 'kanji').map((s) => (s.intro ? { ...s.item, intro: true } : s.item)));
    setIndex(0);
    setRatings([]);
    setRated(new Set());
    setHeard(null);
    setShowBack(false);
    setPhase(next.length > 0 ? 'reviewing' : 'done');
  }, []);

  const fail = useCallback((e: unknown) => {
    setError(e instanceof Error ? e.message : String(e));
    setPhase('error');
  }, []);

  /** Cards to practise (not in `exclude`): English -> Japanese ones in both decks, or the deck's own. */
  const practiceQueue = useCallback(
    (exclude: string[], count: number) =>
      isProduce
        ? getProductionPracticeQueue(exclude, count, new Date(), 'all')
        : // The lists picked in Review settings first, then the weakest (the shared queue's own order for a deck).
          getFlashcardPracticeQueue(exclude, count, new Date(), deck),
    [isProduce, deck],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      // Practice rounds are as long as the learner picked (`count`), else their last pick.
      const next = inGuide
        ? await guideCards()
        : isSlipping
        ? await getSlippingCards()
        : params.mode === 'practice'
          ? await practiceQueue([], Number(params.count) || (await getUiSettings()).practiceCount)
          : await getFlashcardQueue(await getFlashcardSettings(), new Date(), deck).then((q) => [...q.due, ...q.fresh]);
      if (active) startRound(next, params.mode === 'practice' ? 'practice' : 'review');
    })().catch((e: unknown) => {
      if (active) fail(e);
    });
    return () => {
      active = false;
    };
  }, [inGuide, isSlipping, deck, params.mode, params.count, practiceQueue, startRound, fail]);

  useEffect(() => {
    flashcardScheduling()
      .then(setScheduling)
      .catch(() => undefined);
    flashcardScheduling('wordprod')
      .then(setProductionScheduling)
      .catch(() => undefined);
    getFlashcardSettings()
      .then(setStyles)
      .catch(() => undefined);
    if (voiceAvailability().recognize) {
      getSpeechSettings()
        .then((speech) => {
          if (!speech.answerAloud) return;
          setAloud(true);
          // The engine's slow setup now, so the first card listens at once.
          void prepareRecognition(engine);
        })
        .catch(() => undefined);
    }
  }, [engine]);

  // On the summary: is there anything left to practise, or new cards beyond today's limit?
  useEffect(() => {
    if (phase !== 'done' || isSlipping || inGuide) return;
    let active = true;
    (async () => {
      if (isProduce) {
        const practice = await practiceQueue(seen, PRACTICE_ROUND_MAX);
        if (active) setExtras({ practice: practice.length, fresh: false, myWords: 0, listsFirst: false });
        return;
      }
      const settings = await getFlashcardSettings();
      // One day for the checks: the settings, lists and counts read once.
      const now = new Date();
      const day = flashcardDay(settings, now);
      const [practice, fresh, mine, listsFirst] = await Promise.all([
        countFlashcardPractice(deck, seen, now),
        getExtraNewFlashcards(settings, 1, now, deck, day),
        deck === 'main' ? getFlashcardQueue(settings, now, 'mine', day) : null,
        hasPriorityLists(settings.priorityLists),
      ]);
      if (active) {
        setExtras({
          practice,
          fresh: fresh.length > 0,
          myWords: mine ? mine.due.length + mine.fresh.length : 0,
          listsFirst,
        });
      }
    })().catch(() => undefined);
    return () => {
      active = false;
    };
  }, [phase, seen, inGuide, isSlipping, isProduce, deck, practiceQueue]);

  /** Another round from the summary: practice (cards not seen this session) or more new cards. */
  const nextRound = (kind: 'practice' | 'new', count = PRACTICE_ROUND) => {
    setPhase('loading');
    const load =
      kind === 'practice'
        ? practiceQueue(seen, count)
        : getFlashcardSettings().then((settings) => getExtraNewFlashcards(settings, EXTRA_NEW_CARDS, new Date(), deck));
    load.then((next) => startRound(next, kind === 'practice' ? 'practice' : 'review')).catch(fail);
  };

  const card = cards[index];
  const style: CardStyle = card ? cardStyle(card, cardStyles) : 'read';
  const at = card ? `${cardKey(card)}:${index}` : '';
  const voiceTarget = card && aloud ? cardVoiceTarget(card, style, { readingOnFront }) : null;
  const heardHere = heard?.at === at ? heard.line : null;

  useEffect(() => {
    if (card) shownAt.current = Date.now();
  }, [card]);
  const { startQuestion, answer: trackAnswer, finish: finishTracking } = useLearningSession('flashcards');
  useEffect(() => {
    if (phase === 'done') finishTracking();
    else if (phase === 'reviewing' && card && !card.intro) startQuestion();
  }, [phase, card, index, startQuestion, finishTracking]);
  const justArrived = useArrivalGuard(card ?? null);

  useEffect(() => {
    if (phase !== 'done' || inGuide) return;
    getFlashcardForecast(7)
      .then(setForecast)
      .catch(() => undefined);
  }, [phase, inGuide]);

  const close = () => router.back();

  /** "Got it" on an introduction: nothing is rated or logged; its test comes a few cards later. */
  const meet = () => {
    void Haptics.selectionAsync();
    setShowBack(false);
    if (index + 1 >= cards.length) setPhase('done');
    else setIndex(index + 1);
  };

  const rate = async (rating: Rating) => {
    if (!card || saving) return;
    setSaving(true);
    try {
      // Practice is a real review too, logged as practice.
      const practising = mode === 'practice' || card.practice;
      const reviewed = await recordFlashcardReview(card.kind, card.refId, rating, {
        durationMs: msSince(shownAt.current),
        practice: practising,
        produce: card.produce,
        style,
      });
      trackAnswer(card.produce ? 'produce' : 'flashcard', rating !== 'again');
      void Haptics.notificationAsync(
        rating === 'again' ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success,
      );
      // The summary counts each card once, by its first rating this round.
      const key = cardKey(card);
      if (!rated.has(key)) {
        setRated(new Set(rated).add(key));
        setRatings((r) => [...r, rating]);
        if (inGuide) await updateGuideDay((d) => ({ ...d, remembered: [...d.remembered, `c:${key}`] })).catch(() => undefined);
      }
      setBurst((b) => nextBurst(b, rating !== 'again', ratings.length));
      setShowBack(false);
      // Again: the card comes back at the end of this session (it is due again today), until it is known.
      const again = { ...card, memory: reviewed.memory, isNew: false };
      const next = rating === 'again' ? [...cards, again] : cards;
      if (next !== cards) setCards(next);
      if (index + 1 >= next.length) setPhase('done');
      else setIndex(index + 1);
    } catch (e) {
      Alert.alert('Could not save this review', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  if (inGuide && (phase === 'done' || phase === 'error')) {
    return (
      <View style={[styles.page, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <GuideStepDone guide={guide} step="remember" detail={remembered} />
      </View>
    );
  }

  if (phase === 'loading' || phase === 'error') {
    return (
      <View style={[styles.page, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        {phase === 'error' ? (
          <EmptyView text={error ?? 'This session could not be loaded.'} action={{ label: 'Close', onPress: close }} />
        ) : (
          <LoadingView />
        )}
      </View>
    );
  }

  if (phase === 'done' || !card) {
    const remembered = ratings.filter((r) => r !== 'again').length;
    const keepGoing: KeepGoingOption[] = [];
    if (extras && extras.myWords > 0) {
      keepGoing.push({
        label: `My words · ${extras.myWords} waiting`,
        detail: 'Its own daily limit',
        onPress: () => router.replace({ pathname: '/flashcards', params: { deck: 'mine' } }),
      });
    }
    if (extras && extras.practice > 0) {
      keepGoing.push({
        label: 'Practise more',
        detail: extras.listsFirst ? 'Lists first, then weakest' : 'Weakest first',
        onPress: () => setChoosingCount(true),
      });
    }
    if (extras?.fresh) {
      keepGoing.push({
        label: `Learn ${EXTRA_NEW_CARDS} more new cards`,
        detail: 'Past today’s limit',
        onPress: () => nextRound('new'),
      });
    }
    const title =
      ratings.length === 0
        ? isSlipping
          ? 'Nothing keeps slipping'
          : mode === 'practice'
            ? 'Nothing to practise'
            : deck === 'mine'
              ? 'No words due'
              : 'No kanji due'
        : isSlipping
          ? 'Slipping cards reviewed'
          : mode === 'practice'
            ? 'Practice complete'
            : 'Session complete';
    const nothing = isSlipping
      ? ''
      : mode !== 'practice'
        ? 'Nothing due, and today’s new cards are done.'
        : isProduce
          ? 'Every ready English → Japanese card is practised.'
          : 'Every card that isn’t due is practised.';
    const figure = (value: string, label: string, color: string) => (
      <View style={styles.figure} accessible accessibilityLabel={`${value} ${label}`}>
        <Text style={[styles.figureValue, { color }]} maxFontSizeMultiplier={MaxScale.display}>
          {value}
        </Text>
        <Text style={[styles.figureLabel, { color: colors.textSecondary }]}>{label}</Text>
      </View>
    );
    return (
      <>
        <DrillSummary
          title={title}
          correct={remembered}
          total={ratings.length}
          emptyText={nothing}
          missed={[]}
          score={
            <View style={styles.figures}>
              {figure(String(ratings.length), 'reviewed', colors.text)}
              {figure(`${Math.round((remembered / ratings.length) * 100)}%`, 'remembered', colors.sageText)}
            </View>
          }
          paddingTop={insets.top}
          paddingBottom={insets.bottom}
          onClose={close}
        >
          {forecast.length > 0 ? (
            <Section title="Due in the next 7 days">
              <DistributionBars
                labelWidth={64 * Math.min(fontScale, 2)}
                items={forecast.map((day) => ({ key: day.date, label: dayLabel(day.date), count: day.count }))}
              />
            </Section>
          ) : null}
          <KeepGoing options={keepGoing} />
        </DrillSummary>
        <PracticeCountSheet
          visible={choosingCount}
          noun="cards"
          max={extras?.practice}
          onStart={(count) => nextRound('practice', count)}
          onClose={() => setChoosingCount(false)}
        />
      </>
    );
  }

  const intervals = previewIntervals(card.memory, new Date(), {
    ...(card.produce ? productionScheduling : scheduling),
    seed: flashcardSeed(storedKind(card.kind, card.produce), card.refId),
  });
  const nextReview = (rating: Rating) => (intervals[rating] === 0 ? 'later today' : `in ${intervals[rating]} days`);

  // The header counts cards, as the Review tab does, not steps (an introduction and its test, an Again repeat).
  const progress = sessionProgress(cards.map(cardKey), index, rated);
  // The queue's name (Today's Study runs Kanji, then Words).
  const queue = isSlipping ? 'Keeps slipping' : isProduce ? 'English → Japanese' : (inGuide ? card.kind !== 'kanji' : deck === 'mine') ? 'My words' : 'Kanji';
  const answered = showBack || card.intro === true;
  const shownStyle = card.intro ? 'read' : style;
  // Practice, or a card already rated today: only the day's first rating moves its memory, so all that is left
  // to say is missed or not.
  const twoRatings = mode === 'practice' || card.practice || ratedOnDay(card.memory);
  const ratingButton = (rating: Rating) => (
    <FilledButton
      key={rating}
      label={RATING_LABELS[rating]}
      detail={twoRatings && rating === 'again' ? 'again soon' : formatInterval(intervals[rating])}
      tone={RATING_TONES[rating]}
      disabled={saving}
      onPress={() => void rate(rating)}
      accessibilityLabel={
        !twoRatings
          ? `${RATING_LABELS[rating]}, next review ${nextReview(rating)}`
          : rating === 'again'
            ? 'Forgot, again soon'
            : `Fine, next review ${nextReview('good')}`
      }
      style={stack ? styles.ratingStacked : styles.grow}
    />
  );

  return (
    <View style={[styles.page, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <PracticeHeader
          index={progress.position - 1}
          total={progress.total}
          count={progress.again ? 'Again' : undefined}
          title={queue}
          onClose={close}
        />
        {inGuide ? <GuideBar step="remember" position={guide.position} total={guide.total} onSkip={() => void guide.next()} /> : null}
      </View>

      <ScrollView key={at} contentContainerStyle={[styles.card, height < SHORT_SCREEN && styles.cardShort]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {/* Top-aligned, so the headword stays put when the card turns. */}
        <FlashcardFront
          key={`front-${at}`}
          card={card}
          style={shownStyle}
          answered={answered}
          hideKind={!isSlipping}
          note={!card.intro && (mode === 'practice' || card.practice) ? 'Practice' : null}
        />
        {answered ? (
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
        ) : (
          <Text style={[styles.question, { color: colors.textSecondary }]}>{frontQuestion(card, style)}</Text>
        )}
        {!showBack && voiceTarget ? (
          <CardVoice
            key={`tools-${at}`}
            target={voiceTarget}
            engine={engine}
            onHeard={(line) => {
              // The card turns as if Show was tapped; the learner still rates it.
              setHeard({ at, line });
              setShowBack(true);
            }}
          />
        ) : null}
        {showBack && heardHere ? <Text style={[styles.heard, { color: colors.textSecondary }]}>{heardHere}</Text> : null}
        {answered ? (
          <FlashcardBack
            key={`back-${at}`}
            card={card}
            style={shownStyle}
            headed={card.kind === 'word' && shownStyle === 'read'}
          />
        ) : null}
      </ScrollView>

      {card.intro ? (
        <ActionBar
          secondary={
            card.kind === 'kanji' ? (
              <FilledButton
                label="Practice sheet"
                icon={Grid3x3}
                variant="outline"
                onPress={() => router.push({ pathname: '/sheet/[literal]', params: { literal: card.label } })}
              />
            ) : undefined
          }
        >
          <FilledButton label="Got it" onPress={meet} chevron />
        </ActionBar>
      ) : (
        <ActionBar>
          {showBack ? (
            <View style={styles.ratings}>{(twoRatings ? (['again', 'good'] as const) : RATINGS).map(ratingButton)}</View>
          ) : (
            <FilledButton
              label="Show answer"
              onPress={() => {
                if (justArrived()) return;
                void Haptics.selectionAsync();
                setShowBack(true);
              }}
            />
          )}
        </ActionBar>
      )}
      <FeedbackBurst burst={burst} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  header: {
    paddingHorizontal: Spacing.md,
  },
  card: {
    ...ReadingColumn,
    gap: Spacing.lg,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  cardShort: {
    gap: Spacing.ms,
    paddingTop: Spacing.sm,
  },
  question: {
    ...TextStyles.rowDetail,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  heard: {
    ...TextStyles.meta,
  },
  ratings: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  grow: {
    flex: 1,
  },
  ratingStacked: {
    flexBasis: '45%',
    flexGrow: 1,
  },
  figures: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.xl,
  },
  figure: {
    alignItems: 'center',
  },
  figureValue: {
    ...TextStyles.numeral,
  },
  figureLabel: {
    ...TextStyles.meta,
  },
});
