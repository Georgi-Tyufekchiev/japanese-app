import * as Haptics from 'expo-haptics';
import { Stack, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WritingBoard } from '@/components/canvas/WritingBoard';
import { ComboBadge, FeedbackBurst, nextBurst, Stamp, type Burst } from '@/components/Celebrate';
import { FilledButton } from '@/components/FilledButton';
import { RubyText } from '@/components/RubyText';
import { Fonts, Spacing } from '@/constants/theme';
import { useCanvasSize } from '@/hooks/useCanvasSize';
import { useTheme } from '@/hooks/useTheme';
import { getCompoundDrill, getDrillSettings, setLeitnerStatus } from '@/services/db';
import { useBrowserStore } from '@/store/browserStore';
import type { CompoundItem, DrillDifficulty } from '@/types/review';
import { compoundSteps, kanjiReadingInWord, type CompoundStep } from '@/utils/drills';
import { sessionStamp } from '@/utils/encouragement';

const WORDS_PER_DRILL = 8;
/** Header, prompt and grading bar around the board. */
const SCREEN_CHROME = 240;

type Phase = 'loading' | 'error' | 'writing' | 'done';

/** Result of each written kanji, keyed by character index within the current word. */
type StepResults = Map<number, boolean>;

/**
 * Compound word drill: write whole words (two or more kanji you have started) one kanji at a time,
 * from the reading and meaning. A failed kanji drops back to Leitner box 1; a pass changes nothing,
 * so this practice can never be used to skip scheduled reviews. A clue (the hidden kanji's reading and
 * meaning) is shown on easy, behind a Hint button on normal, and not at all on hard.
 */
export default function CompoundDrillScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const canvasSize = useCanvasSize(SCREEN_CHROME);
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
            <Text style={[styles.body, { color: colors.vermilion }]}>{error}</Text>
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
                  : `Missed kanji went back to Box 1 so they come up in tomorrow's review:`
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

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="End drill">
          <X color={colors.textSecondary} size={26} />
        </Pressable>
        <View style={styles.headerMiddle}>
          <Text style={[styles.progress, { color: colors.textSecondary }]}>
            Word {wordIndex + 1} / {items.length}
          </Text>
          <ComboBadge count={combo} />
        </View>
        <Pressable
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setRevealed(true);
          }}
          disabled={revealed || wordDone}
          hitSlop={10}
          accessibilityRole="button"
          style={[styles.reveal, { backgroundColor: colors.indigo, opacity: revealed || wordDone ? 0.35 : 1 }]}
        >
          <Text style={styles.revealLabel}>Reveal</Text>
        </Pressable>
      </View>

      <View style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {wordDone ? (
          <RubyText segments={item.word.furigana} fontSize={30} />
        ) : (
          <Text style={[styles.reading, { color: colors.text }]}>{item.word.reading}</Text>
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
                <Text key={i} style={[styles.slotKana, { color: colors.textSecondary }]}>
                  {step.char}
                </Text>
              );
            }
            const color =
              result === true ? colors.sage : result === false ? colors.vermilion : isCurrent ? colors.indigo : colors.border;
            return (
              <View key={i} style={[styles.slot, { borderColor: color }, isCurrent && styles.slotCurrent]}>
                <Text style={[styles.slotText, { color }]}>
                  {result !== undefined || (isCurrent && revealed) ? step.char : isCurrent ? '?' : ''}
                </Text>
              </View>
            );
          })}
        </View>
        {showClue && clue ? (
          <Text style={[styles.clue, { color: colors.indigo }]} accessibilityLiveRegion="polite">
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
            <Text style={[styles.hint, { color: colors.indigo }]}>Hint</Text>
          </Pressable>
        ) : null}
      </View>

      {kanji ? (
        <WritingBoard
          key={`${wordIndex}-${current}`}
          strokePaths={kanji.strokePaths}
          size={canvasSize}
          revealed={revealed}
          locked={revealed}
        />
      ) : null}

      <View style={styles.footer}>
        {wordDone ? (
          <FilledButton label={wordIndex + 1 >= items.length ? 'Finish' : 'Next word'} onPress={nextWord} chevron />
        ) : revealed ? (
          <>
            <Text style={[styles.question, { color: colors.textSecondary }]}>
              Did you write {steps[current].char} correctly? A miss sends it back to Box 1.
            </Text>
            <View style={styles.gradeRow}>
              <FilledButton label="Missed" color={colors.vermilion} onPress={() => void grade(false)} style={styles.grade} />
              <FilledButton label="Got it" color={colors.sage} onPress={() => void grade(true)} style={styles.grade} />
            </View>
          </>
        ) : (
          <Text style={[styles.question, { color: colors.textSecondary }]}>
            Write the highlighted kanji, then tap Reveal. Stroke order replay is available above the canvas.
          </Text>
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
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  reveal: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: 16,
  },
  revealLabel: {
    color: '#FFFFFF',
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '600',
  },
  prompt: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.sm + 4,
    gap: Spacing.xs,
    alignItems: 'center',
  },
  reading: {
    fontFamily: Fonts.ui,
    fontSize: 24,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: 15,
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
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotCurrent: {
    borderWidth: 2,
  },
  slotText: {
    fontFamily: Fonts.kanji,
    fontSize: 24,
  },
  slotKana: {
    fontFamily: Fonts.ui,
    fontSize: 22,
  },
  clue: {
    fontFamily: Fonts.ui,
    fontSize: 15,
    textAlign: 'center',
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
  footer: {
    marginTop: 'auto',
    gap: Spacing.sm,
  },
  question: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    textAlign: 'center',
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
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
  },
  summary: {
    padding: Spacing.lg,
    gap: Spacing.lg,
  },
  summaryTitle: {
    fontFamily: Fonts.uiBold,
    fontSize: 24,
    textAlign: 'center',
  },
  missed: {
    fontFamily: Fonts.kanji,
    fontSize: 28,
    textAlign: 'center',
    letterSpacing: 6,
  },
});
