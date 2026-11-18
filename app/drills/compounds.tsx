import * as Haptics from 'expo-haptics';
import { Stack, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WritingBoard } from '@/components/canvas/WritingBoard';
import { ComboBadge, FeedbackBurst, nextBurst, Stamp, type Burst } from '@/components/Celebrate';
import { FilledButton } from '@/components/FilledButton';
import { RubyWord } from '@/components/RubyWord';
import { Fonts, IconSize, MaxScale, Radius, Spacing, Type } from '@/constants/theme';
import { useCanvasFit } from '@/hooks/useCanvasSize';
import { useTheme } from '@/hooks/useTheme';
import { getCompoundDrill, getDrillSettings, setLeitnerStatus } from '@/services/db';
import { useBrowserStore } from '@/store/browserStore';
import { leitnerName } from '@/types/kanji';
import type { CompoundItem, DrillDifficulty } from '@/types/review';
import { compoundSteps, kanjiReadingInWord, type CompoundStep } from '@/utils/drills';
import { sessionStamp } from '@/utils/encouragement';
import { holdSync } from '@/services/sync';

const WORDS_PER_DRILL = 8;
/** Header, prompt and grading bar around the board: the estimate until they have been measured. */
const SCREEN_CHROME = 240;
/** Measured around the canvas; the board reports its own controls. */
const FIT_PARTS = ['header', 'prompt', 'board', 'footer'] as const;
/** The three gaps between header, prompt, board and footer, and the padding under the footer. */
const FIT_SPACING = Spacing.sm * 4;

type Phase = 'loading' | 'error' | 'writing' | 'done';

/** Result of each written kanji, keyed by character index within the current word. */
type StepResults = Map<number, boolean>;

/**
 * Compound word drill: write whole words (two or more kanji you have started) one kanji at a time,
 * from the reading and meaning. A failed kanji drops back to the first writing box (Starting); a pass changes nothing,
 * so this practice can never be used to skip scheduled reviews. A clue (the hidden kanji's reading and
 * meaning) is shown on easy, behind a Hint button on normal, and not at all on hard.
 */
export default function CompoundDrillScreen() {
  // A sync from the other device waits until this session ends.
  useEffect(() => holdSync(), []);
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const notifyProgressChanged = useBrowserStore((state) => state.notifyProgressChanged);

  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<CompoundItem[]>([]);
  const [wordIndex, setWordIndex] = useState(0);
  const [results, setResults] = useState<StepResults>(new Map());
  const [revealed, setRevealed] = useState(false);
  const [missed, setMissed] = useState<string[]>([]);
  const [wordsDone, setWordsDone] = useState(0);
  const [difficulty, setDifficulty] = useState<DrillDifficulty>('easy');
  const [hintShown, setHintShown] = useState(false);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const [burst, setBurst] = useState<Burst | null>(null);
  const [combo, setCombo] = useState(0);

  useEffect(() => {
    let active = true;
    getDrillSettings()
      .then(async (settings) => ({ settings, drill: await getCompoundDrill(WORDS_PER_DRILL, settings.difficulty) }))
      .then(({ settings, drill }) => {
        if (!active) return;
        setDifficulty(settings.difficulty);
        setItems(drill);
        setPhase(drill.length > 0 ? 'writing' : 'done');
      })
      .catch((e: unknown) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : String(e));
        setPhase('error');
      });
    return () => {
      active = false;
    };
  }, []);

  // One step per kanji written; the canvas takes what the measured parts leave (Dynamic Type).
  const {
    size: canvasSize,
    measure,
    report,
  } = useCanvasFit({
    parts: FIT_PARTS,
    spacing: FIT_SPACING,
    estimate: SCREEN_CHROME,
    step: `${wordIndex}-${results.size}`,
  });
  const reportBoard = useCallback((height: number) => report('board', height), [report]);
  // The prompt may scroll on a short screen at large text sizes, so its content (not its frame) is measured.
  const reportPrompt = useCallback(
    (_width: number, height: number) => report('prompt', height + StyleSheet.hairlineWidth * 2),
    [report],
  );

  const close = () => router.back();
  const item = items[wordIndex];
  const steps: CompoundStep[] = item
    ? (compoundSteps(item.word.word, new Set(item.kanji.map((k) => k.literal))) ?? [])
    : [];
  // Index (into steps) of the next kanji to write; -1 once the whole word is written.
  const current = steps.findIndex((step, i) => step.write && !results.has(i));
  const kanji = current >= 0 ? item?.kanji.find((k) => k.literal === steps[current].char) : undefined;

  const grade = async (passed: boolean) => {
    if (!kanji) return;
    void Haptics.notificationAsync(
      passed ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
    );
    if (!passed) {
      setMissed((m) => (m.includes(kanji.literal) ? m : [...m, kanji.literal]));
      if (kanji.leitnerBox !== 1) {
        try {
          await setLeitnerStatus(kanji.id, 1);
          notifyProgressChanged();
        } catch (e) {
          Alert.alert('Could not update progress', e instanceof Error ? e.message : String(e));
        }
      }
    }
    setResults((r) => new Map(r).set(current, passed));
    setRevealed(false);
    setHintShown(false);
    setBurst((b) => nextBurst(b, passed, score.total));
    setCombo((c) => (passed ? c + 1 : 0));
    setScore((s) => ({ right: s.right + (passed ? 1 : 0), total: s.total + 1 }));
  };

  const nextWord = () => {
    setWordsDone((n) => n + 1);
    setResults(new Map());
    if (wordIndex + 1 >= items.length) setPhase('done');
    else setWordIndex(wordIndex + 1);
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

  if (phase === 'done' || !item) {
    const stamp = sessionStamp(score.right, score.total);
    return (
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={[styles.summary, { paddingTop: insets.top + Spacing.xl }]}
      >
        <Stack.Screen options={{ headerShown: false }} />
        <Text style={[styles.summaryTitle, { color: colors.text }]}>
          {items.length === 0 ? 'No words yet' : 'Drill complete'}
        </Text>
        {stamp ? <Stamp phrase={stamp} /> : null}
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          {items.length === 0
            ? 'Compound drills use words whose kanji you have all started. Review some kanji first, then come back.'
            : `${wordsDone} ${wordsDone === 1 ? 'word' : 'words'} written. ${
                missed.length === 0
                  ? 'No kanji missed.'
                  : `Missed kanji went back to ${leitnerName(1)} so they come up in tomorrow's review:`
              }${hintsUsed > 0 ? ` Hints used: ${hintsUsed}.` : ''}`}
        </Text>
        {missed.length > 0 ? (
          <Text style={[styles.missed, { color: colors.text }]}>{missed.join(' ')}</Text>
        ) : null}
        <FilledButton label="Done" onPress={close} />
      </ScrollView>
    );
  }

  const wordDone = current < 0;
  // Clue for the kanji being written: its reading in this word and its meaning.
  const clue = kanji
    ? [kanjiReadingInWord(item.word.furigana, kanji.literal), kanji.meanings.slice(0, 2).join(', ')]
        .filter(Boolean)
        .join(' · ')
    : null;
  const showClue = !wordDone && !revealed && (difficulty === 'easy' || hintShown);
  const question = wordDone
    ? ''
    : `Did you write ${steps[current].char} correctly? A miss sends it back to ${leitnerName(1)}.`;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header} onLayout={measure('header')}>
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="End drill">
          <X color={colors.textSecondary} size={IconSize.lg} />
        </Pressable>
        <View style={styles.headerMiddle}>
          <Text style={[styles.progress, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
            Word {wordIndex + 1} / {items.length}
          </Text>
          <ComboBadge count={combo} />
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}
        contentContainerStyle={styles.promptContent}
        onContentSizeChange={reportPrompt}
        alwaysBounceVertical={false}
      >
        {wordDone ? (
          <RubyWord segments={item.word.furigana} conjugation={item.word.conjugation} fontSize={30} />
        ) : (
          <Text style={[styles.reading, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
            {item.word.reading}
          </Text>
        )}
        <Text style={[styles.meaning, { color: colors.textSecondary }]} numberOfLines={2}>
          {item.word.meaning}
        </Text>
        <View style={styles.slots} accessibilityLabel="Word progress">
          {steps.map((step, i) => {
            const result = results.get(i);
            const isCurrent = i === current;
            if (!step.write) {
              return (
                <Text
                  key={i}
                  style={[styles.slotKana, { color: colors.textSecondary }]}
                  maxFontSizeMultiplier={MaxScale.display}
                >
                  {step.char}
                </Text>
              );
            }
            const color =
              result === true ? colors.sage : result === false ? colors.vermilion : isCurrent ? colors.indigo : colors.border;
            return (
              <View key={i} style={[styles.slot, { borderColor: color }, isCurrent && styles.slotCurrent]}>
                {/* large text: the kanji in its square keeps the accent of its result */}
                <Text style={[styles.slotText, { color }]} maxFontSizeMultiplier={MaxScale.display}>
                  {result !== undefined || (isCurrent && revealed) ? step.char : isCurrent ? '?' : ''}
                </Text>
              </View>
            );
          })}
        </View>
        {showClue && clue ? (
          <Text
            style={[styles.clue, { color: colors.indigoText }]}
            maxFontSizeMultiplier={MaxScale.label}
            accessibilityLiveRegion="polite"
          >
            ? = {clue}
          </Text>
        ) : difficulty === 'normal' && !wordDone && !revealed ? (
          <Pressable
            onPress={() => {
              void Haptics.selectionAsync();
              setHintShown(true);
              setHintsUsed((n) => n + 1);
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Show a clue for this kanji"
          >
            <Text style={[styles.hint, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
              Hint
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {kanji ? (
        <WritingBoard
          key={`${wordIndex}-${current}`}
          strokePaths={kanji.strokePaths}
          size={canvasSize}
          revealed={revealed}
          locked={revealed}
          onChromeHeight={reportBoard}
          reserveFeedback
        />
      ) : null}

      <View style={styles.footer} onLayout={measure('footer')}>
        {wordDone ? (
          <FilledButton label={wordIndex + 1 >= items.length ? 'Finish' : 'Next word'} onPress={nextWord} chevron />
        ) : revealed ? (
          <>
            <Text style={[styles.question, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
              {question}
            </Text>
            <View style={styles.gradeRow}>
              <FilledButton label="Missed" color={colors.vermilion} onPress={() => void grade(false)} style={styles.grade} />
              <FilledButton label="Got it" color={colors.sage} onPress={() => void grade(true)} style={styles.grade} />
            </View>
          </>
        ) : (
          // The question's room is held above Reveal, so the canvas keeps its size after Reveal.
          <>
            <Text
              style={[styles.question, styles.hidden]}
              maxFontSizeMultiplier={MaxScale.label}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {question}
            </Text>
            <FilledButton
              label="Reveal"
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
    gap: Spacing.sm,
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
    alignItems: 'center',
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: Type.xl,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    textAlign: 'center',
  },
  slots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  slot: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotCurrent: {
    borderWidth: 2,
  },
  slotText: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xl,
  },
  slotKana: {
    fontFamily: Fonts.ui,
    fontSize: Type.xl,
  },
  clue: {
    fontFamily: Fonts.ui,
    fontSize: Type.md,
    textAlign: 'center',
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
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
  missed: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
    textAlign: 'center',
    letterSpacing: 6,
  },
});
