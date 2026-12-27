import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StrokeCount, WritingBoard } from '@/components/canvas/WritingBoard';
import { AudioButton } from '@/components/AudioButton';
import { FeedbackBurst, nextBurst, type Burst } from '@/components/Celebrate';
import { PracticeHeader } from '@/components/drills/PracticeHeader';
import { DrillSummary } from '@/components/DrillSummary';
import { FilledButton } from '@/components/FilledButton';
import { GuideBar } from '@/components/guide/GuideBar';
import { useGuideStep } from '@/components/guide/thread';
import { KeepGoing, type KeepGoingOption } from '@/components/KeepGoing';
import { PracticeCountSheet } from '@/components/PracticeCountSheet';
import { RubyText } from '@/components/RubyText';
import { EmptyView, LoadingView } from '@/components/StateView';
import { Fonts, MaxScale, ReadingColumn, Spacing, TextStyles, Type } from '@/constants/theme';
import { useAnnounce } from '@/hooks/useAnnounce';
import { useLearningSession } from '@/hooks/useLearningSession';
import { useArrivalGuard } from '@/hooks/useArrivalGuard';
import { useCanvasFit } from '@/hooks/useCanvasSize';
import { useTheme } from '@/hooks/useTheme';
import {
  getFlashcardQueue,
  getFlashcardSettings,
  getKanjiDetails,
  getNewKanji,
  countWritingPractice,
  getWritingPracticeQueue,
  getWritingQueue,
  getUiSettings,
  getUsableWritingSource,
  getWritingSettings,
  recordWritingPractice,
  recordWritingReview,
} from '@/services/db';
import { getGuide, updateGuideDay } from '@/services/db/guide';
import { useBrowserStore } from '@/store/browserStore';
import {
  leitnerName,
  READING_TYPE_LABELS,
  type KanjiDetails,
  type KanjiSummary,
  type LeitnerBox,
  type LeitnerStatus,
} from '@/types/kanji';
import { decodeWritingSource, EXTRA_NEW_KANJI, PRACTICE_ROUND, type FlashcardDeck, type WritingSource } from '@/types/review';
import { GUIDE_BUDGETS } from '@/utils/guide';
import { sessionProgress, withIntroductions } from '@/utils/introductions';
import { listedReadings } from '@/utils/kanjiReadings';
import { afterMiss, afterRelearn, dropUnseen, partsLine, type RelearnStage, type SessionStep } from '@/utils/relearn';
import { maskKanji, MASK, pickExampleWord, PROMPT_READINGS, spokenReadings } from '@/utils/reviewPrompt';
import { speakAutomatically } from '@/utils/speech';
import { holdSync } from '@/services/sync';

/** Header, prompt and grading bar around the board: the estimate until they have been measured. */
const SCREEN_CHROME = 250;
/** Measured around the canvas; the board reports its own controls. */
const FIT_PARTS = ['header', 'prompt', 'board', 'footer'] as const;
const QUESTION = 'Every stroke there?';
/** Below this window height the screen is short: less room under the canvas and between the parts. */
const SHORT_SCREEN = 700;

interface Graded {
  from: LeitnerStatus;
  to: LeitnerBox;
  /** Days until the next writing review. */
  interval?: number;
  literal: string;
  passed: boolean;
}

type Phase = 'loading' | 'error' | 'writing' | 'done';
/** review: today's due and new kanji, scheduled with FSRS. practice: extra rounds afterwards. */
type Mode = 'review' | 'practice';

const PRACTICE_DETAIL = 'Weakest first';

/** The status line's lead on a relearning step. */
const RELEARN_LEADS: Record<RelearnStage, string> = {
  trace: 'Relearn · trace it',
  copy: 'Relearn · without the outline',
  recall: 'Relearn · from memory',
  final: 'Once more · from memory',
};

const kanjiCount = (queue: SessionStep<KanjiSummary>[]) => new Set(queue.map((s) => s.item.id)).size;

/** The two lines shown after grading: what happened to the box, and when it comes back. */
function describeGraded(graded: Graded, mode: Mode): [string, string] {
  const where =
    graded.from === graded.to ? `Stays ${leitnerName(graded.to)}` : `${leitnerName(graded.from)} → ${leitnerName(graded.to)}`;
  return [mode === 'practice' ? `Practice · ${where}` : where, `Next review ${intervalText(graded.interval ?? 1)}`];
}

function intervalText(days: number): string {
  if (days === 1) return 'tomorrow';
  if (days === 7) return 'in a week';
  if (days === 14) return 'in 2 weeks';
  if (days === 30) return 'in a month';
  return `in ${days} days`;
}

/**
 * Writing review session (Leitner). The prompt shows meaning, readings and a word with the kanji hidden;
 * the learner writes it, reveals the answer over their drawing and grades themselves. Each grade is
 * saved immediately, so closing mid-session loses nothing. A forgotten kanji (Forgot, or Fail after Reveal) is logged
 * once and then relearned in the session (utils/relearn.ts), up to the day's limit. When the day's kanji are done, the summary
 * offers practice rounds (`?mode=practice` starts with one) and more new kanji than the daily limit.
 */
export default function SessionScreen() {
  // A sync from the other device waits until this session ends.
  useEffect(() => holdSync(), []);
  // `dueOnly=1`: only the due kanji, no new ones (the Review tab's "due outside this source" hint).
  const params = useLocalSearchParams<{
    source?: string;
    then?: string;
    mode?: string;
    count?: string;
    dueOnly?: string;
    guide?: string;
  }>();
  const router = useRouter();
  // The guided session's Remember (docs/guided-session.md): a few due kanji, then on to its cards.
  const inGuide = params.guide === '1';
  const guide = useGuideStep('remember', inGuide);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight, fontScale } = useWindowDimensions();
  const short = windowHeight < SHORT_SCREEN;
  // Short and narrow: a smaller meaning, so it and both readings show without scrolling.
  const small = short && windowWidth < 360;
  const gap = short ? Spacing.xs : Spacing.sm;
  // The one place under the canvas (count, then feedback and question): a fixed height, so the canvas never moves.
  const statusHeight = TextStyles.meta.lineHeight * (short ? 2 : 3) * Math.min(fontScale, MaxScale.label);
  // The prompt's height before Reveal, held after it so what Reveal adds scrolls instead of pushing the canvas.
  const [promptFrame, setPromptFrame] = useState<number | null>(null);
  const notifyProgressChanged = useBrowserStore((state) => state.notifyProgressChanged);
  // A grade changed writing progress: the Kanji tab hears it once, when the session ends, not after every kanji.
  const progressChanged = useRef(false);
  useEffect(
    () => () => {
      if (progressChanged.current) notifyProgressChanged();
    },
    [notifyProgressChanged],
  );

  const routeSource = useMemo(() => decodeWritingSource(params.source), [params.source]);
  // The route's source as it can be used (a list gone since the link was made: all kanji, as Today and Review count).
  const [source, setSource] = useState<WritingSource>(routeSource);
  const [phase, setPhase] = useState<Phase>('loading');
  const [mode, setMode] = useState<Mode>(params.mode === 'practice' ? 'practice' : 'review');
  // `practice`: how many kanji another practice round could hold.
  const [extras, setExtras] = useState<{ practice: number; fresh: boolean } | null>(null);
  // Today's Study flow (`then=flashcards`): the flashcard queue with cards left, Kanji before Words (null: none, just
  // Done; undefined: not known yet, the Kanji queue).
  const [nextDeck, setNextDeck] = useState<FlashcardDeck | null | undefined>(undefined);
  // Every kanji shown this session, so each practice round brings different ones.
  const [seen, setSeen] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  // The session's steps: a new kanji is introduced first and tested a few steps later (utils/introductions.ts), a
  // forgotten one relearned (utils/relearn.ts).
  const [queue, setQueue] = useState<SessionStep<KanjiSummary>[]>([]);
  // How many more kanji may be forgotten in today's review (null: no limit, as in the rounds after it).
  const [forgetsLeft, setForgetsLeft] = useState<number | null>(null);
  // Due kanji left for the next days.
  const [waiting, setWaiting] = useState(0);
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [index, setIndex] = useState(0);
  const [details, setDetails] = useState<Map<string, KanjiDetails>>(new Map());
  const [revealed, setRevealed] = useState(false);
  const [hintUsed, setHintUsed] = useState(false);
  const [drawn, setDrawn] = useState(0);
  const [graded, setGraded] = useState<Graded | null>(null);
  const [saving, setSaving] = useState(false);
  // State is too slow for two presses in one frame.
  const savingNow = useRef(false);
  const [results, setResults] = useState<Graded[]>([]);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [choosingCount, setChoosingCount] = useState(false);
  // When the current kanji appeared, for the review's duration.
  const shownAt = useRef(0);
  const requested = useRef(new Set<string>());
  // The canvas takes what the measured header, prompt, board controls and footer leave (Dynamic Type).
  // A step is one kanji of one round (`seen` grows with each round).
  const {
    size: canvasSize,
    measure,
    report,
  } = useCanvasFit({
    parts: FIT_PARTS,
    // The three gaps between header, prompt, board and footer, and the padding under the footer.
    spacing: gap * 3 + Spacing.sm,
    estimate: SCREEN_CHROME,
    step: `${seen.length}:${index}`,
  });
  const reportBoard = useCallback((height: number) => report('board', height), [report]);
  // The prompt may scroll on a short screen at large text sizes, so its content (not its frame) is measured.
  const reportPrompt = useCallback(
    (_width: number, height: number) => {
      if (!revealed) report('prompt', height);
    },
    [report, revealed],
  );

  const startRound = useCallback((next: KanjiSummary[], nextMode: Mode) => {
    setSeen((ids) => [...ids, ...next.map((k) => k.id)]);
    setExtras(null);
    setMode(nextMode);
    setQueue(withIntroductions(next, (k) => k.leitnerBox === null));
    setIndex(0);
    setResults([]);
    setGraded(null);
    setRevealed(false);
    setHintUsed(false);
    setDrawn(0);
    setPhase(next.length > 0 ? 'writing' : 'done');
  }, []);

  const fail = useCallback((e: unknown) => {
    setError(e instanceof Error ? e.message : String(e));
    setPhase('error');
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const [settings, usable] = await Promise.all([getWritingSettings(), getUsableWritingSource(routeSource)]);
      // Practice rounds are as long as the learner picked (`count`), else their last pick.
      const practiceCount = Number(params.count) || (await getUiSettings()).practiceCount;
      let practice = params.mode === 'practice';
      const today = practice ? null : await getWritingQueue(usable, settings.dailyNewLimit);
      const day = inGuide ? (await getGuide()).day : null;
      let next = today && inGuide
        ? day
          ? today.due
              .filter((k) => !day.remembered.includes(`w:${k.id}`))
              .slice(0, Math.max(0, GUIDE_BUDGETS[day.length].writing - day.remembered.filter((r) => r.startsWith('w:')).length))
          : []
        : today
        ? params.dueOnly === '1'
          ? today.due
          : [...today.due, ...today.fresh]
        : await getWritingPracticeQueue(usable, [], practiceCount);
      // Nothing due (e.g. "Review this list" after today's reviews): practise instead of a dead end.
      // The Today tab's Study flow moves on to flashcards rather than practising, and a day whose limit is used up
      // ends with what waits: a practice round's misses would be real ones.
      if (next.length === 0 && !practice && !inGuide && params.then !== 'flashcards' && !today?.waiting) {
        practice = true;
        next = await getWritingPracticeQueue(usable, [], practiceCount);
      }
      if (!active) return;
      setSource(usable);
      setAutoAdvance(settings.autoAdvance);
      setForgetsLeft(today?.forgetsLeft ?? null);
      setWaiting(today?.waiting ?? 0);
      startRound(next, practice ? 'practice' : 'review');
    })().catch((e: unknown) => {
      if (active) fail(e);
    });
    return () => {
      active = false;
    };
  }, [params.mode, params.then, params.count, params.dueOnly, inGuide, routeSource, startRound, fail]);

  // Inside the session the writing hands straight on to the cards; so does a queue that can't be read.
  const handOn = inGuide && (phase === 'done' || phase === 'error');
  useEffect(() => {
    if (handOn) router.replace({ pathname: '/flashcards', params: { guide: '1' } });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the step ends
  }, [handOn]);

  // On the summary: is there anything left to practise, or new kanji beyond today's limit?
  useEffect(() => {
    if (phase !== 'done' || inGuide) return;
    let active = true;
    Promise.all([countWritingPractice(source, seen), getNewKanji(source, 1)])
      .then(([practice, fresh]) => {
        if (active) setExtras({ practice, fresh: fresh.length > 0 });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [phase, inGuide, source, seen]);

  // Today's Study goes on to the cards: to the Kanji queue, or to Words when the kanji are done (the writing just
  // reviewed holds its kanji's cards back until tomorrow, so the Kanji queue is often empty by now).
  useEffect(() => {
    if (phase !== 'done' || params.then !== 'flashcards') return;
    let active = true;
    (async () => {
      const settings = await getFlashcardSettings();
      const left = async (deck: FlashcardDeck) => {
        const queue = await getFlashcardQueue(settings, new Date(), deck);
        return queue.due.length + queue.fresh.length > 0;
      };
      const next = (await left('main')) ? 'main' : (await left('mine')) ? 'mine' : null;
      if (active) setNextDeck(next);
    })().catch(() => {
      if (active) setNextDeck('main');
    });
    return () => {
      active = false;
    };
  }, [phase, params.then]);

  /** Another round from the summary: practice (kanji not seen this session) or more new kanji. */
  const nextRound = (kind: 'practice' | 'new', count = PRACTICE_ROUND) => {
    setPhase('loading');
    setForgetsLeft(null);
    const load =
      kind === 'practice' ? getWritingPracticeQueue(source, seen, count) : getNewKanji(source, EXTRA_NEW_KANJI);
    load.then((next) => startRound(next, kind === 'practice' ? 'practice' : 'review')).catch(fail);
  };

  // Load the current kanji's details and prefetch the next one.
  useEffect(() => {
    for (const { item: next } of queue.slice(index, index + 2)) {
      if (requested.current.has(next.literal)) continue;
      requested.current.add(next.literal);
      getKanjiDetails(next.literal)
        .then((loaded) => {
          if (loaded) setDetails((map) => new Map(map).set(next.literal, loaded));
        })
        .catch(() => requested.current.delete(next.literal));
    }
  }, [queue, index]);

  const step = queue[index];
  const item = step?.item;
  const intro = step?.intro ?? false;
  const relearn = step?.relearn;
  // Met with the answer shown: a new kanji's introduction, or a forgotten one being traced.
  const shown = intro || relearn === 'trace';
  const kanji = item ? details.get(item.literal) : undefined;
  const { startQuestion, answer: trackAnswer, finish: finishTracking } = useLearningSession('writing');
  useEffect(() => {
    if (phase === 'done') finishTracking();
    else if (phase === 'writing' && kanji && !shown) startQuestion();
  }, [phase, kanji, index, shown, startQuestion, finishTracking]);
  const justArrived = useArrivalGuard(kanji ? `${kanji.literal}:${index}` : null);
  // WritingBoard says the stroke feedback; this is the grade's result.
  useAnnounce(graded ? describeGraded(graded, mode).join('. ') : null);
  useAnnounce(relearn ? RELEARN_LEADS[relearn] : null);

  // Each step (the introduction and, later, the test) starts its own timer and says the readings.
  useEffect(() => {
    if (!kanji) return;
    shownAt.current = Date.now();
    speakAutomatically(spokenReadings(kanji));
  }, [kanji, index]);

  const goOn = useCallback(
    (length: number) => {
      setGraded(null);
      setRevealed(false);
      setHintUsed(false);
      setDrawn(0);
      if (index + 1 >= length) setPhase('done');
      else setIndex(index + 1);
    },
    [index],
  );
  const advance = () => goOn(queue.length);

  /** The miss is saved: relearn the kanji, and stop bringing others once the day's forgetting is used up. */
  const forget = (missed: KanjiSummary) => {
    let next = queue;
    // A new kanji was never remembered, so it takes none of the day's limit.
    if (forgetsLeft !== null && missed.leitnerBox !== null) {
      setForgetsLeft(forgetsLeft - 1);
      if (forgetsLeft <= 1) {
        next = dropUnseen(queue, index);
        const dropped = kanjiCount(queue) - kanjiCount(next);
        setWaiting((n) => n + dropped);
      }
    }
    next = afterMiss(next, index);
    setQueue(next);
    goOn(next.length);
  };

  /** `slip`: a pass with every stroke there but one backwards or out of order (counts as Hard). */
  const grade = async (passed: boolean, slip = false) => {
    if (!item || savingNow.current) return;
    savingNow.current = true;
    setSaving(true);
    try {
      const result =
        mode === 'practice'
          ? await recordWritingPractice(item.id, passed, undefined, hintUsed, slip)
          : await recordWritingReview(item.id, passed, { durationMs: Date.now() - shownAt.current, hintUsed, slip });
      trackAnswer('writing', passed);
      if (inGuide) await updateGuideDay((d) => ({ ...d, remembered: [...d.remembered, `w:${item.id}`] })).catch(() => undefined);
      const entry = { ...result, literal: item.literal, passed };
      setResults((r) => [...r, entry]);
      setBurst((b) => nextBurst(b, passed, results.length));
      progressChanged.current = true;
      void Haptics.notificationAsync(
        passed ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
      );
      if (!passed) forget(item);
      else if (autoAdvance) advance();
      else setGraded(entry);
    } catch (e) {
      Alert.alert('Could not save this review', e instanceof Error ? e.message : String(e));
    } finally {
      savingNow.current = false;
      setSaving(false);
    }
  };

  /** A relearning try after the trace: nothing is logged, a miss only brings the kanji back sooner. */
  const retried = (passed: boolean) => {
    // Counted as practice answers, as a flashcard's Again repeats are.
    trackAnswer('writing', passed);
    setBurst((b) => nextBurst(b, passed, results.length));
    void Haptics.notificationAsync(
      passed ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
    );
    const next = afterRelearn(queue, index, passed);
    setQueue(next);
    goOn(next.length);
  };

  const close = () => router.back();

  if (handOn) return <LoadingView />;

  if (phase === 'loading' || phase === 'error') {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        {phase === 'error' ? (
          <EmptyView text={error ?? ''} action={{ label: 'Close', onPress: close }} />
        ) : (
          <LoadingView />
        )}
      </>
    );
  }

  if (phase === 'done') {
    const keepGoing: KeepGoingOption[] = [];
    if (extras && extras.practice > 0) {
      keepGoing.push({
        label: 'Practise more',
        detail: PRACTICE_DETAIL,
        onPress: () => setChoosingCount(true),
      });
    }
    if (extras?.fresh) {
      keepGoing.push({
        label: `Learn ${EXTRA_NEW_KANJI} more new kanji`,
        detail: 'Past today’s limit',
        onPress: () => nextRound('new'),
      });
    }
    const toCards = params.then === 'flashcards' && nextDeck !== null;
    const passed = results.filter((r) => r.passed).length;
    const failed = results.filter((r) => !r.passed);
    return (
      <>
        <DrillSummary
          title={
            results.length === 0
              ? mode === 'practice'
                ? 'Nothing to practise'
                : 'Nothing to review'
              : mode === 'practice'
                ? 'Practice complete'
                : 'Session complete'
          }
          correct={passed}
          total={results.length}
          emptyText={
            mode === 'practice'
              ? 'Every kanji here is practised.'
              : waiting > 0
                ? ''
                : 'Nothing due, and today’s new kanji are done.'
          }
          missed={failed.map((r) => r.literal)}
          paddingTop={insets.top}
          paddingBottom={insets.bottom}
          onClose={
            toCards
              ? () =>
                  router.replace(
                    nextDeck === 'mine' ? { pathname: '/flashcards', params: { deck: 'mine' } } : '/flashcards',
                  )
              : close
          }
          closeLabel={toCards ? (nextDeck === 'mine' ? 'Continue to words' : 'Continue to flashcards') : undefined}
          onDone={toCards ? close : undefined}
        >
          {failed.length > 0 ? (
            <Text style={[styles.tomorrow, { color: colors.textSecondary }]}>{failed.length} again tomorrow</Text>
          ) : null}
          {waiting > 0 ? (
            <Text style={[styles.tomorrow, { color: colors.textSecondary }]}>{waiting} more waiting, for the next days</Text>
          ) : null}
          <KeepGoing options={keepGoing} />
        </DrillSummary>
        <PracticeCountSheet
          visible={choosingCount}
          noun="kanji"
          max={extras?.practice}
          onStart={(count) => nextRound('practice', count)}
          onClose={() => setChoosingCount(false)}
        />
      </>
    );
  }

  const example = kanji ? pickExampleWord(kanji.words, kanji.literal) : null;
  const spoken = kanji ? spokenReadings(kanji) : '';
  const parts = kanji && relearn === 'trace' ? partsLine(kanji) : null;
  const answerShown = revealed || shown;
  // The header counts kanji, as the Review tab does, not steps (an introduction and its test share a number).
  const progress = sessionProgress(
    queue.map((s) => s.item.literal),
    index,
    new Set(results.map((r) => r.literal)),
  );

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm, gap },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View onLayout={measure('header')}>
        <PracticeHeader
          index={progress.position - 1}
          total={progress.total}
          count={relearn ? 'Again' : undefined}
          title={mode === 'practice' ? 'Practice' : 'Writing'}
          onClose={close}
        />
        {inGuide ? <GuideBar step="remember" position={guide.position} total={guide.total} onSkip={() => void guide.next()} /> : null}
      </View>

      {/* Prompt: everything but the kanji itself (until revealed) */}
      <ScrollView
        style={[styles.prompt, revealed && promptFrame !== null && { height: promptFrame, flexShrink: 0 }]}
        onLayout={(event) => {
          if (!revealed) setPromptFrame(event.nativeEvent.layout.height);
        }}
        contentContainerStyle={styles.promptContent}
        onContentSizeChange={reportPrompt}
        alwaysBounceVertical={false}
      >
        {kanji ? (
          <>
            <View style={styles.promptTop}>
              {/* Before Reveal a 〇 holds the answer's place (as in the word below), so nothing moves when it comes. */}
              <View
                style={styles.answerBox}
                accessibilityElementsHidden={!answerShown}
                importantForAccessibility={answerShown ? 'auto' : 'no-hide-descendants'}
              >
                <Text
                  style={[styles.answer, { color: answerShown ? colors.text : colors.indigoText }]}
                  maxFontSizeMultiplier={MaxScale.display}
                >
                  {answerShown ? kanji.literal : MASK}
                </Text>
              </View>
              <View style={styles.promptText}>
                <Text
                  style={[styles.meaning, small && styles.smallMeaning, { color: colors.text }]}
                  lineBreakStrategyIOS="push-out"
                >
                  {kanji.meanings.slice(0, 3).join(', ')}
                </Text>
                {(['on', 'kun'] as const).map((type) => {
                  const listed = listedReadings(kanji, type, PROMPT_READINGS);
                  return listed.length > 0 ? (
                    <View key={type} style={styles.readingRow}>
                      <Text
                        style={[styles.readings, styles.readingLabel, { color: colors.textSecondary }]}
                        maxFontSizeMultiplier={MaxScale.label}
                      >
                        {READING_TYPE_LABELS[type]}
                      </Text>
                      <Text style={[styles.readings, styles.readingList, { color: colors.text }]}>
                        {listed.join('、')}
                      </Text>
                    </View>
                  ) : null;
                })}
              </View>
              {spoken ? <AudioButton text={spoken} box={44} label="Say the readings again" /> : null}
            </View>
            {example ? (
              <View>
                <RubyText
                  segments={answerShown ? example.furigana : maskKanji(example.furigana, kanji.literal)}
                  fontSize={Type.lg}
                  highlight={answerShown ? kanji.literal : MASK}
                />
                <Text style={[styles.exampleMeaning, { color: colors.textSecondary }]}>{example.meaning}</Text>
              </View>
            ) : null}
            {answerShown && kanji.note ? (
              <Text style={[styles.exampleMeaning, { color: colors.textSecondary }]}>{kanji.note}</Text>
            ) : null}
            {parts ? <Text style={[styles.exampleMeaning, { color: colors.textSecondary }]}>{parts}</Text> : null}
          </>
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )}
      </ScrollView>

      {kanji ? (
        <WritingBoard
          key={`${kanji.literal}:${index}`}
          strokePaths={kanji.strokePaths}
          size={canvasSize}
          revealed={revealed}
          locked={revealed}
          introduce={shown}
          onHint={() => {
            if (!revealed) setHintUsed(true);
          }}
          onDrawnCountChange={setDrawn}
          onChromeHeight={reportBoard}
          status={(feedback) => (
            <ScrollView style={{ height: statusHeight }} contentContainerStyle={styles.status} alwaysBounceVertical={false}>
              {revealed ? (
                <>
                  {feedback ? (
                    <Text
                      style={[styles.question, { color: feedback.ok ? colors.sageText : colors.vermilionText }]}
                      maxFontSizeMultiplier={MaxScale.label}
                      accessibilityLiveRegion="polite"
                    >
                      {feedback.text}
                    </Text>
                  ) : null}
                  {graded ? null : (
                    <Text style={[styles.question, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
                      {[
                        QUESTION,
                        drawn !== kanji.strokeCount ? `You drew ${drawn} of ${kanji.strokeCount} strokes.` : null,
                        // The outline changes nothing while relearning.
                        hintUsed && !relearn ? 'You used a hint.' : null,
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    </Text>
                  )}
                </>
              ) : (
                <StrokeCount
                  // The kanji's stage and the stroke count.
                  lead={
                    relearn
                      ? RELEARN_LEADS[relearn]
                      : intro
                        ? 'New kanji · trace it'
                        : item.leitnerBox === null
                          ? 'New kanji · from memory'
                          : leitnerName(item.leitnerBox)
                  }
                  drawn={drawn}
                  expected={kanji.strokePaths.length}
                  revealed={false}
                  style={styles.question}
                />
              )}
            </ScrollView>
          )}
        />
      ) : null}

      <View style={styles.footer} onLayout={measure('footer')}>
        {shown ? (
            <View style={styles.gradeRow}>
              <FilledButton
                label="Practice sheet"
                variant="outline"
                disabled={!kanji}
                onPress={() => {
                  // Forgot and Fail sit here just before a trace: a double tap must not land.
                  if (!intro && justArrived()) return;
                  if (kanji) router.push({ pathname: '/sheet/[literal]', params: { literal: kanji.literal } });
                }}
                style={styles.grade}
              />
              <FilledButton
                label={intro ? 'Got it' : 'Next'}
                disabled={!kanji}
                onPress={() => {
                  if (!intro && justArrived()) return;
                  advance();
                }}
                chevron
                style={styles.grade}
              />
            </View>
        ) : graded ? (
          <View style={styles.resultRow}>
            <Text
              style={[styles.resultText, { color: graded.passed ? colors.sageText : colors.vermilionText }]}
              maxFontSizeMultiplier={MaxScale.label}
            >
              {describeGraded(graded, mode)[0]}
              {'\n'}
              <Text style={{ color: colors.textSecondary }}>{describeGraded(graded, mode)[1]}</Text>
            </Text>
            <FilledButton label={index + 1 >= queue.length ? 'Finish' : 'Next'} onPress={advance} chevron />
          </View>
        ) : revealed && relearn ? (
            <View style={styles.gradeRow}>
              <FilledButton
                label="Missed"
                accessibilityLabel="Missed, try it again"
                tone="miss"
                onPress={() => retried(false)}
                style={styles.grade}
              />
              <FilledButton label="Got it" tone="pass" onPress={() => retried(true)} style={styles.grade} />
            </View>
        ) : revealed ? (
            <View style={styles.gradeRow}>
              <FilledButton
                label="Fail"
                tone="miss"
                disabled={saving}
                onPress={() => void grade(false)}
                style={styles.grade}
              />
              <FilledButton
                label="Slip"
                accessibilityLabel="Pass with a slip"
                tone="pass"
                variant="outline"
                disabled={saving}
                onPress={() => void grade(true, true)}
                style={styles.grade}
              />
              <FilledButton
                label="Pass"
                tone="pass"
                disabled={saving}
                onPress={() => void grade(true)}
                style={styles.grade}
              />
            </View>
        ) : (
          // At the bottom, where the thumb already is (and the free hand on a tablet), where Pass and Fail come.
          <View style={styles.gradeRow}>
            {relearn ? null : (
              <FilledButton
                label="Forgot"
                accessibilityLabel="Forgot this kanji, relearn it"
                tone="miss"
                variant="outline"
                disabled={!kanji || saving}
                onPress={() => {
                  if (justArrived()) return;
                  void grade(false);
                }}
                style={styles.grade}
              />
            )}
            <FilledButton
              label="Reveal"
              disabled={!kanji || saving}
              onPress={() => {
                if (justArrived()) return;
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setRevealed(true);
              }}
              style={styles.reveal}
            />
          </View>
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
  // A scroll view only so it can give way on a short screen at large text sizes: it never grows, and may shrink.
  prompt: {
    flexGrow: 0,
    flexShrink: 1,
    minHeight: 56,
  },
  promptContent: {
    ...ReadingColumn,
    maxWidth: ReadingColumn.maxWidth - 2 * Spacing.md,
    gap: Spacing.xs,
  },
  promptTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.ms,
  },
  promptText: {
    flex: 1,
    gap: 2,
  },
  // One width for the 〇 and the kanji, at any text size the glyph is capped to.
  answerBox: {
    minWidth: Type.display,
    alignItems: 'center',
  },
  answer: {
    fontFamily: Fonts.kanji,
    fontSize: Type.display,
    lineHeight: 48,
  },
  meaning: {
    ...TextStyles.title,
  },
  // With both readings and the gap this fills the short prompt, so no line of the example peeks in.
  smallMeaning: {
    fontSize: Type.lg,
    lineHeight: 28,
  },
  readings: {
    ...TextStyles.meta,
    fontFamily: Fonts.ui,
  },
  // The On and Kun labels share one column, so their readings start on one line.
  readingRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  readingLabel: {
    minWidth: 48,
  },
  readingList: {
    flex: 1,
  },
  exampleMeaning: {
    ...TextStyles.rowDetail,
  },
  footer: {
    ...ReadingColumn,
    maxWidth: ReadingColumn.maxWidth - 2 * Spacing.md,
    marginTop: 'auto',
  },
  question: {
    ...TextStyles.meta,
    textAlign: 'center',
  },
  status: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  gradeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  // Three across on a narrow phone: the word keeps its room at a large text size.
  grade: {
    flex: 1,
    paddingHorizontal: Spacing.xs,
  },
  // The main button beside Forgot: twice its width.
  reveal: {
    flex: 2,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  resultText: {
    ...TextStyles.rowDetail,
    flex: 1,
    fontWeight: '600',
  },
  tomorrow: {
    ...TextStyles.meta,
    textAlign: 'center',
  },
});
