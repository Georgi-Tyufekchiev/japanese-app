import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Grid3x3, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CardVoice } from '@/components/CardVoice';
import { DistributionBars } from '@/components/DistributionBars';
import { FeedbackBurst, nextBurst, Stamp, type Burst } from '@/components/Celebrate';
import { FilledButton } from '@/components/FilledButton';
import { FlashcardBack, FlashcardFront, frontQuestion } from '@/components/FlashcardContent';
import { KeepGoing, type KeepGoingOption } from '@/components/KeepGoing';
import { PracticeCountSheet } from '@/components/PracticeCountSheet';
import { accentFill, Fonts, IconSize, MaxScale, Radius, SECTION_TITLE_STYLE, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import {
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
  hasPriorityLists,
  getUiSettings,
  recordFlashcardReview,
} from '@/services/db';
import { formatInterval } from '@/services/srs/dates';
import { previewIntervals, ratedOnDay, RATINGS, type Rating, type SchedulerOptions } from '@/services/srs/fsrs';
import {
  cardStyle,
  EXTRA_NEW_CARDS,
  PRACTICE_ROUND,
  type CardStyle,
  type Flashcard,
  type FlashcardDeck,
  type FlashcardSettings,
  type ForecastDay,
} from '@/types/review';
import { useDisplayStore } from '@/store/displayStore';
import { cardVoiceTarget } from '@/utils/cardVoice';
import { sessionStamp } from '@/utils/encouragement';
import { sessionProgress, withIntroductions } from '@/utils/introductions';
import { holdSync } from '@/services/sync';
import { deviceEngine, prepareRecognition, voiceAvailability } from '@/services/voice';

type Phase = 'loading' | 'error' | 'reviewing' | 'done';
/** review: today's due and new cards, rated with FSRS. practice: extra rounds afterwards. */
type Mode = 'review' | 'practice';

/** A card in this round: a word's English -> Japanese card is a card of its own. */
const cardKey = (card: Flashcard) => `${card.kind}:${card.refId}${card.produce ? ':produce' : ''}`;

/**
 * One scale, how quickly the answer came (the learner's choice, 18 November 2026): wrong or nothing, right but dug
 * for (Hard is still remembered), right after a moment, right with no thinking.
 */
const RATING_LABELS: Record<Rating, string> = { again: 'Forgot', hard: 'Slow', good: 'Fine', easy: 'Instant' };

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
  const params = useLocalSearchParams<{ mode?: string; count?: string; deck?: string; slipping?: string; produce?: string }>();
  // The cards that keep slipping (Review tab): due ones rated as usual, the others as practice.
  const isSlipping = params.slipping === '1';
  // English -> Japanese practice (Review tab, with `mode=practice`): only the production cards, both decks.
  const isProduce = params.produce === '1' && params.mode === 'practice';
  // The Words queue (`?deck=mine`): My words, a deck of their own; without it, the Kanji queue (kanji cards only).
  const deck: FlashcardDeck = params.deck === 'mine' ? 'mine' : 'main';
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [phase, setPhase] = useState<Phase>('loading');
  const [mode, setMode] = useState<Mode>(params.mode === 'practice' ? 'practice' : 'review');
  // Every card shown this session, so each practice round brings different ones.
  const [seen, setSeen] = useState<string[]>([]);
  // On the summary: what else there is (practice, new cards past the limit, My words waiting after the main deck).
  // `listsFirst`: practice takes the lists picked in Review settings first.
  const [extras, setExtras] = useState<{ practice: boolean; fresh: boolean; myWords: number; listsFirst: boolean } | null>(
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
      const next = isSlipping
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
  }, [isSlipping, deck, params.mode, params.count, practiceQueue, startRound, fail]);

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
    if (phase !== 'done' || isSlipping) return;
    let active = true;
    (async () => {
      if (isProduce) {
        const practice = await practiceQueue(seen, 1);
        if (active) setExtras({ practice: practice.length > 0, fresh: false, myWords: 0, listsFirst: false });
        return;
      }
      const settings = await getFlashcardSettings();
      // One day for the checks: the settings, lists and counts read once.
      const now = new Date();
      const day = flashcardDay(settings, now);
      const [practice, fresh, mine, listsFirst] = await Promise.all([
        getFlashcardPracticeQueue(seen, 1, now, deck, { listsFirst: settings.priorityLists }),
        getExtraNewFlashcards(settings, 1, now, deck, day),
        deck === 'main' ? getFlashcardQueue(settings, now, 'mine', day) : null,
        hasPriorityLists(settings.priorityLists),
      ]);
      if (active) {
        setExtras({
          practice: practice.length > 0,
          fresh: fresh.length > 0,
          myWords: mine ? mine.due.length + mine.fresh.length : 0,
          listsFirst,
        });
      }
    })().catch(() => undefined);
    return () => {
      active = false;
    };
  }, [phase, seen, isSlipping, isProduce, deck, practiceQueue]);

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

  useEffect(() => {
    if (phase !== 'done') return;
    getFlashcardForecast(7)
      .then(setForecast)
      .catch(() => undefined);
  }, [phase]);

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
      void Haptics.impactAsync(
        rating === 'again' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light,
      );
      // The summary counts each card once, by its first rating this round.
      const key = cardKey(card);
      if (!rated.has(key)) {
        setRated(new Set(rated).add(key));
        setRatings((r) => [...r, rating]);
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

  if (phase === 'loading' || phase === 'error') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        {phase === 'error' ? (
          <>
            <Text style={[styles.body, { color: colors.vermilionText }]}>{error}</Text>
            <FilledButton label="Close" onPress={close} />
          </>
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )}
      </View>
    );
  }

  if (phase === 'done' || !card) {
    const remembered = ratings.filter((r) => r !== 'again').length;
    const stamp = sessionStamp(remembered, ratings.length);
    // large text: the 44 pt percentage may keep the accent
    const rememberedStyle = { color: colors.sage };
    const keepGoing: KeepGoingOption[] = [];
    if (extras && extras.myWords > 0) {
      keepGoing.push({
        label: `Words · ${extras.myWords} waiting`,
        detail: 'Its own daily limit',
        onPress: () => router.replace({ pathname: '/flashcards', params: { deck: 'mine' } }),
      });
    }
    if (extras?.practice) {
      keepGoing.push({
        label: 'Practice more',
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
    return (
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={[styles.summary, { paddingTop: insets.top + Spacing.xl }]}
      >
        <Stack.Screen options={{ headerShown: false }} />
        <Text style={[styles.summaryTitle, { color: colors.text }]}>
          {ratings.length === 0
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
                : 'Session complete'}
        </Text>
        {stamp ? <Stamp phrase={stamp} /> : null}
        {ratings.length === 0 ? (
          isSlipping ? null : (
            <Text style={[styles.body, { color: colors.textSecondary }]}>
              {mode === 'practice'
                ? isProduce
                  ? 'Every ready English → Japanese card is practised.'
                  : 'Every card that isn’t due is practised.'
                : 'Nothing due, and today’s new cards are done.'}
            </Text>
          )
        ) : (
          <View style={styles.summaryCounts}>
            <View style={styles.summaryCount}>
              <Text style={[styles.summaryValue, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
                {ratings.length}
              </Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>reviewed</Text>
            </View>
            <View style={styles.summaryCount}>
              <Text style={[styles.summaryValue, rememberedStyle]} maxFontSizeMultiplier={MaxScale.display}>
                {Math.round((remembered / ratings.length) * 100)}%
              </Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>remembered</Text>
            </View>
          </View>
        )}
        {forecast.length > 0 ? (
          <View style={[styles.forecast, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.forecastTitle, { color: colors.textSecondary }]}>Due in the next 7 days</Text>
            <DistributionBars
              labelWidth={64}
              items={forecast.map((day) => ({ key: day.date, label: dayLabel(day.date), count: day.count }))}
            />
          </View>
        ) : null}
        <KeepGoing options={keepGoing} />
        <FilledButton label="Done" onPress={close} />
        <PracticeCountSheet
          visible={choosingCount}
          noun="cards"
          onStart={(count) => nextRound('practice', count)}
          onClose={() => setChoosingCount(false)}
        />
      </ScrollView>
    );
  }

  const intervals = previewIntervals(card.memory, new Date(), {
    ...(card.produce ? productionScheduling : scheduling),
    seed: flashcardSeed(storedKind(card.kind, card.produce), card.refId),
  });
  // Solid fills with their paired foreground (4.5:1 or more; Hard's amber takes dark ink).
  const ratingFills: Record<Rating, { fill: string; foreground: string }> = {
    again: accentFill(colors, 'vermilion'),
    hard: accentFill(colors, 'amber'),
    good: accentFill(colors, 'sage'),
    easy: accentFill(colors, 'indigo'),
  };
  const nextReview = (rating: Rating) => (intervals[rating] === 0 ? 'later today' : `in ${intervals[rating]} days`);

  // The header counts cards, as the Review tab does, not steps (an introduction and its test, an Again repeat).
  const progress = sessionProgress(cards.map(cardKey), index, rated);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="End session">
          <X color={colors.textSecondary} size={IconSize.lg} />
        </Pressable>
        <View style={styles.headerMiddle}>
          <Text
            style={[styles.progress, { color: colors.textSecondary }]}
            numberOfLines={1}
            maxFontSizeMultiplier={MaxScale.label}
          >
            {[
              // The queue's name (Today's Study runs Kanji, then Words).
              isSlipping || isProduce ? null : deck === 'mine' ? 'Words' : 'Kanji',
              card.intro ? 'New' : mode === 'practice' || card.practice ? 'Practice' : null,
              progress.again ? 'Again' : `${progress.position} / ${progress.total}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.card} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <FlashcardFront key={at} card={card} style={card.intro ? 'read' : style} />
        {showBack || card.intro ? (
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
        ) : (
          <Text style={[styles.hint, { color: colors.textSecondary }]}>{frontQuestion(card, style)}</Text>
        )}
        {!showBack && voiceTarget ? (
          <CardVoice
            key={at}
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
        {showBack || card.intro ? <FlashcardBack key={at} card={card} /> : null}
      </ScrollView>

      <View style={styles.footer}>
        {card.intro ? (
          <>
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              Read it and listen.
            </Text>
            <View style={styles.ratings}>
              {card.kind === 'kanji' ? (
                <FilledButton
                  label="Practice sheet"
                  icon={Grid3x3}
                  variant="outline"
                  onPress={() => router.push({ pathname: '/sheet/[literal]', params: { literal: card.label } })}
                  style={styles.introButton}
                />
              ) : null}
              <FilledButton label="Got it" onPress={meet} chevron style={styles.introButton} />
            </View>
          </>
        ) : showBack && (mode === 'practice' || card.practice || ratedOnDay(card.memory)) ? (
          // Practice, or a card already rated today (only the day's first rating moves its memory, so all that
          // is left to say is missed or not).
          <View style={styles.ratings}>
            {(['again', 'good'] as const).map((rating) => (
              <Pressable
                key={rating}
                onPress={() => void rate(rating)}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel={rating === 'again' ? 'Forgot, again soon' : `Fine, next review ${nextReview('good')}`}
                style={({ pressed }) => [
                  styles.rating,
                  { backgroundColor: ratingFills[rating].fill, opacity: saving ? 0.5 : pressed ? 0.8 : 1 },
                ]}
              >
                <Text style={[styles.ratingLabel, { color: ratingFills[rating].foreground }]} maxFontSizeMultiplier={MaxScale.label}>{RATING_LABELS[rating]}</Text>
                <Text style={[styles.ratingInterval, { color: ratingFills[rating].foreground }]} maxFontSizeMultiplier={MaxScale.label}>{rating === 'again' ? 'again soon' : formatInterval(intervals.good)}</Text>
              </Pressable>
            ))}
          </View>
        ) : showBack ? (
          <View style={styles.ratings}>
            {RATINGS.map((rating) => (
              <Pressable
                key={rating}
                onPress={() => void rate(rating)}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel={`${RATING_LABELS[rating]}, next review ${nextReview(rating)}`}
                style={({ pressed }) => [
                  styles.rating,
                  { backgroundColor: ratingFills[rating].fill, opacity: saving ? 0.5 : pressed ? 0.8 : 1 },
                ]}
              >
                <Text style={[styles.ratingLabel, { color: ratingFills[rating].foreground }]} maxFontSizeMultiplier={MaxScale.label}>{RATING_LABELS[rating]}</Text>
                <Text style={[styles.ratingInterval, { color: ratingFills[rating].foreground }]} maxFontSizeMultiplier={MaxScale.label}>{formatInterval(intervals[rating])}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <FilledButton
            label="Show answer"
            onPress={() => {
              void Haptics.selectionAsync();
              setShowBack(true);
            }}
          />
        )}
      </View>
      <FeedbackBurst burst={burst} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.md,
  },
  introButton: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
  },
  headerSpacer: {
    width: IconSize.lg,
  },
  headerMiddle: {
    flexDirection: 'row',
    alignItems: 'center',
    // The queue's name makes the line longer: at large text it shrinks (one line, cut at the end) between the X and its spacer.
    flexShrink: 1,
  },
  progress: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  card: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: Spacing.lg,
    paddingVertical: Spacing.lg,
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    textAlign: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  heard: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
    lineHeight: 18,
    textAlign: 'center',
  },
  footer: {
    paddingTop: Spacing.sm,
  },
  ratings: {
    flexDirection: 'row',
    gap: Spacing.xs + 2,
  },
  rating: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: Radius.md,
    gap: 2,
  },
  ratingLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  ratingInterval: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    opacity: 0.9,
  },
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
  summary: {
    padding: Spacing.lg,
    gap: Spacing.lg,
  },
  summaryTitle: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xl,
    textAlign: 'center',
  },
  summaryCounts: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.xl,
  },
  summaryCount: {
    alignItems: 'center',
  },
  summaryValue: {
    fontFamily: Fonts.latin,
    fontSize: 44,
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
  },
  forecast: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  forecastTitle: {
    ...SECTION_TITLE_STYLE,
  },
});
