import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Grid3x3, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WritingBoard } from '@/components/canvas/WritingBoard';
import { AudioButton } from '@/components/AudioButton';
import { FeedbackBurst, nextBurst, Stamp, type Burst } from '@/components/Celebrate';
import { FilledButton } from '@/components/FilledButton';
import { KeepGoing, type KeepGoingOption } from '@/components/KeepGoing';
import { PracticeCountSheet } from '@/components/PracticeCountSheet';
import { RubyText } from '@/components/RubyText';
import { Fonts, IconSize, MaxScale, Radius, Spacing, Type } from '@/constants/theme';
import { useCanvasFit } from '@/hooks/useCanvasSize';
import { useTheme } from '@/hooks/useTheme';
import {
  getFlashcardQueue,
  getFlashcardSettings,
  getKanjiDetails,
  getNewKanji,
  getWritingPracticeQueue,
  getWritingQueue,
  getUiSettings,
  getUsableWritingSource,
  getWritingSettings,
  recordWritingPractice,
  recordWritingReview,
} from '@/services/db';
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
import { sessionStamp } from '@/utils/encouragement';
import { sessionProgress, withIntroductions, type Step } from '@/utils/introductions';
import { listedReadings } from '@/utils/kanjiReadings';
import { maskKanji, MASK, pickExampleWord, PROMPT_READINGS, spokenReadings } from '@/utils/reviewPrompt';
import { speakAutomatically } from '@/utils/speech';
import { holdSync } from '@/services/sync';

/** Header, prompt and grading bar around the board: the estimate until they have been measured. */
const SCREEN_CHROME = 250;
/** Measured around the canvas; the board reports its own controls. */
const FIT_PARTS = ['header', 'prompt', 'board', 'footer'] as const;
/** The three gaps between header, prompt, board and footer, and the padding under the footer. */
const FIT_SPACING = Spacing.sm * 4;
/** A usual question after Reveal, holding its room before it (invisible, never read out). */
const QUESTION = 'Every stroke there?';
const QUESTION_PLACEHOLDER = `${QUESTION} You drew 3 of 5 strokes. You used a hint.`;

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
 * saved immediately, so closing mid-session loses nothing. When the day's kanji are done, the summary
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
  }>();
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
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
  const [extras, setExtras] = useState<{ practice: boolean; fresh: boolean } | null>(null);
  // Today's Study flow (`then=flashcards`): the flashcard queue with cards left, Kanji before Words (null: none, just
  // Done; undefined: not known yet, the Kanji queue).
  const [nextDeck, setNextDeck] = useState<FlashcardDeck | null | undefined>(undefined);
  // Every kanji shown this session, so each practice round brings different ones.
  const [seen, setSeen] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  // The session's steps: a new kanji is introduced first and tested a few steps later (utils/introductions.ts).
  const [queue, setQueue] = useState<Step<KanjiSummary>[]>([]);
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [index, setIndex] = useState(0);
  const [details, setDetails] = useState<Map<string, KanjiDetails>>(new Map());
  const [revealed, setRevealed] = useState(false);
  const [hintUsed, setHintUsed] = useState(false);
  const [drawn, setDrawn] = useState(0);
  const [graded, setGraded] = useState<Graded | null>(null);
  const [saving, setSaving] = useState(false);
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
    spacing: FIT_SPACING,
    estimate: SCREEN_CHROME,
    step: `${seen.length}:${index}`,
  });
  const reportBoard = useCallback((height: number) => report('board', height), [report]);
  // The prompt may scroll on a short screen at large text sizes, so its content (not its frame) is measured.
  const reportPrompt = useCallback(
    (_width: number, height: number) => report('prompt', height + StyleSheet.hairlineWidth * 2),
    [report],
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
      let next = practice
        ? await getWritingPracticeQueue(usable, [], practiceCount)
        : await getWritingQueue(usable, settings.dailyNewLimit).then((q) =>
            params.dueOnly === '1' ? q.due : [...q.due, ...q.fresh],
          );
      // Nothing due (e.g. "Review this list" after today's reviews): practise instead of a dead end.
      // The Today tab's Study flow moves on to flashcards rather than practising.
      if (next.length === 0 && !practice && params.then !== 'flashcards') {
        practice = true;
        next = await getWritingPracticeQueue(usable, [], practiceCount);
      }
      if (!active) return;
      setSource(usable);
      setAutoAdvance(settings.autoAdvance);
      startRound(next, practice ? 'practice' : 'review');
    })().catch((e: unknown) => {
      if (active) fail(e);
    });
    return () => {
      active = false;
    };
  }, [params.mode, params.then, params.count, params.dueOnly, routeSource, startRound, fail]);

  // On the summary: is there anything left to practise, or new kanji beyond today's limit?
  useEffect(() => {
    if (phase !== 'done') return;
    let active = true;
    Promise.all([getWritingPracticeQueue(source, seen, 1), getNewKanji(source, 1)])
      .then(([practice, fresh]) => {
        if (active) setExtras({ practice: practice.length > 0, fresh: fresh.length > 0 });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [phase, source, seen]);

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
  const kanji = item ? details.get(item.literal) : undefined;

  // Each step (the introduction and, later, the test) starts its own timer and says the readings.
  useEffect(() => {
    if (!kanji) return;
    shownAt.current = Date.now();
    speakAutomatically(spokenReadings(kanji));
  }, [kanji, index]);

  const advance = useCallback(() => {
    setGraded(null);
    setRevealed(false);
    setHintUsed(false);
    setDrawn(0);
    if (index + 1 >= queue.length) setPhase('done');
    else setIndex(index + 1);
  }, [index, queue.length]);

  /** `slip`: a pass with every stroke there but one backwards or out of order (counts as Hard). */
  const grade = async (passed: boolean, slip = false) => {
    if (!item || saving) return;
    setSaving(true);
    try {
      const result =
        mode === 'practice'
          ? await recordWritingPractice(item.id, passed, undefined, hintUsed, slip)
          : await recordWritingReview(item.id, passed, { durationMs: Date.now() - shownAt.current, hintUsed, slip });
      const entry = { ...result, literal: item.literal, passed };
      setResults((r) => [...r, entry]);
      setBurst((b) => nextBurst(b, passed, results.length));
      progressChanged.current = true;
      void Haptics.notificationAsync(
        passed ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
      );
      if (autoAdvance) advance();
      else setGraded(entry);
    } catch (e) {
      Alert.alert('Could not save this review', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const close = () => router.back();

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

  if (phase === 'done') {
    const keepGoing: KeepGoingOption[] = [];
    if (extras?.practice) {
      keepGoing.push({
        label: 'Practice more',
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
    return (
      <>
        {params.then === 'flashcards' && nextDeck !== null ? (
          <Summary
            results={results}
            mode={mode}
            keepGoing={keepGoing}
            paddingTop={insets.top}
            onClose={() =>
              router.replace(nextDeck === 'mine' ? { pathname: '/flashcards', params: { deck: 'mine' } } : '/flashcards')
            }
            closeLabel={nextDeck === 'mine' ? 'Continue to words' : 'Continue to flashcards'}
          />
        ) : (
          <Summary results={results} mode={mode} keepGoing={keepGoing} paddingTop={insets.top} onClose={close} />
        )}
        <PracticeCountSheet
          visible={choosingCount}
          noun="kanji"
          onStart={(count) => nextRound('practice', count)}
          onClose={() => setChoosingCount(false)}
        />
      </>
    );
  }

  const example = kanji ? pickExampleWord(kanji.words, kanji.literal) : null;
  const spoken = kanji ? spokenReadings(kanji) : '';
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
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header} onLayout={measure('header')}>
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="End session">
          <X color={colors.textSecondary} size={IconSize.lg} />
        </Pressable>
        <View style={styles.headerMiddle}>
          <Text style={[styles.progress, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
            {mode === 'practice' ? 'Practice · ' : ''}
            {progress.position} / {progress.total}
          </Text>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      {/* Prompt: everything but the kanji itself (until revealed) */}
      <ScrollView
        style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}
        contentContainerStyle={styles.promptContent}
        onContentSizeChange={reportPrompt}
        alwaysBounceVertical={false}
      >
        {kanji ? (
          <>
            <View style={styles.promptTop}>
              {revealed || intro ? (
                <Text style={[styles.answer, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
                  {kanji.literal}
                </Text>
              ) : null}
              <View style={styles.promptText}>
                <Text
                  style={[styles.status, { color: item.leitnerBox === null ? colors.indigoText : colors.textSecondary }]}
                  maxFontSizeMultiplier={MaxScale.label}
                >
                  {intro
                    ? 'New kanji · trace it'
                    : item.leitnerBox === null
                      ? 'New kanji · from memory'
                      : leitnerName(item.leitnerBox)}
                </Text>
                <Text style={[styles.meaning, { color: colors.text }]} numberOfLines={2} lineBreakStrategyIOS="push-out">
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
                      <Text
                        style={[styles.readings, styles.readingList, { color: colors.textSecondary }]}
                        maxFontSizeMultiplier={MaxScale.label}
                      >
                        {listed.join('、')}
                      </Text>
                    </View>
                  ) : null;
                })}
                {(revealed || intro) && kanji.note ? (
                  <Text style={[styles.note, { color: colors.indigoText }]} numberOfLines={3}>
                    {kanji.note}
                  </Text>
                ) : null}
              </View>
              {spoken ? <AudioButton text={spoken} size={IconSize.lg} label="Say the readings again" /> : null}
            </View>
            {example ? (
              <View style={styles.example}>
                <RubyText
                  segments={revealed || intro ? example.furigana : maskKanji(example.furigana, kanji.literal)}
                  fontSize={Type.lg}
                  maxFontSizeMultiplier={MaxScale.label}
                  highlight={revealed || intro ? kanji.literal : MASK}
                />
                <Text
                  style={[styles.exampleMeaning, { color: colors.textSecondary }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={MaxScale.label}
                >
                  {example.meaning}
                </Text>
              </View>
            ) : null}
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
          introduce={intro}
          onHint={() => {
            if (!revealed) setHintUsed(true);
          }}
          onDrawnCountChange={setDrawn}
          onChromeHeight={reportBoard}
          reserveFeedback
        />
      ) : null}

      <View style={styles.footer} onLayout={measure('footer')}>
        {intro ? (
          <>
            <Text
              style={[styles.question, { color: colors.textSecondary }]}
              lineBreakStrategyIOS="push-out"
              maxFontSizeMultiplier={MaxScale.label}
            >
              Trace it over the outline.
            </Text>
            <View style={styles.gradeRow}>
              <FilledButton
                label="Practice sheet"
                icon={Grid3x3}
                variant="outline"
                disabled={!kanji}
                onPress={() => kanji && router.push({ pathname: '/sheet/[literal]', params: { literal: kanji.literal } })}
                style={styles.grade}
              />
              <FilledButton label="Got it" disabled={!kanji} onPress={advance} chevron style={styles.grade} />
            </View>
          </>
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
        ) : revealed ? (
          <>
            <Text style={[styles.question, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
              {[
                QUESTION,
                kanji && drawn !== kanji.strokeCount ? `You drew ${drawn} of ${kanji.strokeCount} strokes.` : null,
                hintUsed ? 'You used a hint.' : null,
              ]
                .filter(Boolean)
                .join(' ')}
            </Text>
            <View style={styles.gradeRow}>
              <FilledButton
                label="Fail"
                color={colors.vermilion}
                disabled={saving}
                onPress={() => void grade(false)}
                style={styles.grade}
              />
              <FilledButton
                label="Slip"
                accessibilityLabel="Pass with a slip"
                color={colors.sage}
                variant="outline"
                disabled={saving}
                onPress={() => void grade(true, true)}
                style={styles.grade}
              />
              <FilledButton
                label="Pass"
                color={colors.sage}
                disabled={saving}
                onPress={() => void grade(true)}
                style={styles.grade}
              />
            </View>
          </>
        ) : (
          // At the bottom, where the thumb already is (and the free hand on a tablet). The question's room is held
          // above it, so Reveal sits where Pass and Fail come and the canvas keeps its size after Reveal.
          <>
            <Text
              style={[styles.question, styles.hidden]}
              maxFontSizeMultiplier={MaxScale.label}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {QUESTION_PLACEHOLDER}
            </Text>
            <FilledButton
              label="Reveal"
              disabled={!kanji}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setRevealed(true);
              }}
            />
          </>
        )}
      </View>
      <FeedbackBurst burst={burst} />
    </View>
  );
}

function Summary({
  results,
  mode,
  keepGoing,
  paddingTop,
  onClose,
  closeLabel = 'Done',
}: {
  results: Graded[];
  mode: Mode;
  keepGoing: KeepGoingOption[];
  paddingTop: number;
  onClose: () => void;
  closeLabel?: string;
}) {
  const { colors } = useTheme();
  const passed = results.filter((r) => r.passed);
  const failed = results.filter((r) => !r.passed);
  const stamp = sessionStamp(passed.length, results.length);
  // The counts are 44 pt, large enough to keep their accent colours.
  const countStyle = (color: string) => [styles.summaryValue, { color }];
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.summary, { paddingTop: paddingTop + Spacing.xl }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <Text style={[styles.summaryTitle, { color: colors.text }]}>
        {results.length === 0
          ? mode === 'practice'
            ? 'Nothing to practise'
            : 'Nothing to review'
          : mode === 'practice'
            ? 'Practice complete'
            : 'Session complete'}
      </Text>
      {stamp ? <Stamp phrase={stamp} /> : null}
      {results.length === 0 ? (
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          {mode === 'practice' ? 'Every kanji here is practised.' : 'Nothing due, and today’s new kanji are done.'}
        </Text>
      ) : (
        <>
          <View style={styles.summaryCounts}>
            <View style={styles.summaryCount}>
              <Text style={countStyle(colors.sage)}>{passed.length}</Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                {mode === 'practice' ? 'knew it' : 'passed'}
              </Text>
            </View>
            <View style={styles.summaryCount}>
              <Text style={countStyle(colors.vermilion)}>{failed.length}</Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                again tomorrow
              </Text>
            </View>
          </View>
          {failed.length > 0 ? (
            <Text style={[styles.failedList, { color: colors.text }]}>{failed.map((r) => r.literal).join(' ')}</Text>
          ) : null}
        </>
      )}
      <KeepGoing options={keepGoing} />
      <FilledButton label={closeLabel} onPress={onClose} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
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
  headerMiddle: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progress: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  headerSpacer: {
    width: IconSize.lg,
  },
  // A scroll view only so it can give way on a short screen at large text sizes: it never grows, and may shrink.
  prompt: {
    flexGrow: 0,
    flexShrink: 1,
    minHeight: 56,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  promptContent: {
    padding: Spacing.sm + 4,
    gap: Spacing.xs,
    minHeight: 96,
    justifyContent: 'center',
  },
  promptTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  promptText: {
    flex: 1,
    gap: 2,
  },
  answer: {
    fontFamily: Fonts.kanji,
    fontSize: Type.display,
  },
  status: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.lg,
    fontWeight: '500',
  },
  readings: {
    fontFamily: Fonts.ui,
    fontSize: Type.sm,
  },
  // The On and Kun labels share one column, so their readings start on one line.
  readingRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  readingLabel: {
    minWidth: 52,
  },
  readingList: {
    flex: 1,
  },
  note: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontStyle: 'italic',
  },
  example: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  exampleMeaning: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    paddingBottom: Spacing.xs,
  },
  footer: {
    marginTop: 'auto',
    gap: Spacing.sm,
  },
  question: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    textAlign: 'center',
  },
  hidden: {
    opacity: 0,
  },
  gradeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  grade: {
    flex: 1,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  resultText: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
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
    alignItems: 'stretch',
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
    fontSize: 44, // large text: the counts keep their accent colours
    fontWeight: '300',
    fontVariant: ['tabular-nums'],
  },
  failedList: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
    textAlign: 'center',
    letterSpacing: 6,
  },
});
