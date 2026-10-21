import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronRight, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WritingBoard } from '@/components/canvas/WritingBoard';
import { RubyText } from '@/components/RubyText';
import { Fonts, Spacing } from '@/constants/theme';
import { useCanvasSize } from '@/hooks/useCanvasSize';
import { useTheme } from '@/hooks/useTheme';
import { getKanjiDetails, getWritingQueue, getWritingSettings, recordWritingReview } from '@/services/db';
import { useBrowserStore } from '@/store/browserStore';
import { leitnerName, LEITNER_INTERVAL_DAYS, type KanjiDetails, type KanjiSummary } from '@/types/kanji';
import { decodeWritingSource, type WritingReviewResult } from '@/types/review';
import { maskKanji, MASK, pickExampleWord } from '@/utils/reviewPrompt';

/** Header, prompt and grading bar around the board. */
const SCREEN_CHROME = 250;

interface Graded extends WritingReviewResult {
  literal: string;
  passed: boolean;
}

type Phase = 'loading' | 'error' | 'writing' | 'done';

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
 * saved immediately, so closing mid-session loses nothing.
 */
export default function SessionScreen() {
  const params = useLocalSearchParams<{ source?: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const canvasSize = useCanvasSize(SCREEN_CHROME);
  const notifyProgressChanged = useBrowserStore((state) => state.notifyProgressChanged);

  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [queue, setQueue] = useState<KanjiSummary[]>([]);
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [index, setIndex] = useState(0);
  const [details, setDetails] = useState<Map<string, KanjiDetails>>(new Map());
  const [revealed, setRevealed] = useState(false);
  const [hintUsed, setHintUsed] = useState(false);
  const [drawn, setDrawn] = useState(0);
  const [graded, setGraded] = useState<Graded | null>(null);
  const [saving, setSaving] = useState(false);
  const [results, setResults] = useState<Graded[]>([]);
  // When the current kanji appeared, for the review's duration.
  const shownAt = useRef(0);
  const requested = useRef(new Set<string>());

  useEffect(() => {
    let active = true;
    (async () => {
      const settings = await getWritingSettings();
      const next = await getWritingQueue(decodeWritingSource(params.source), settings.dailyNewLimit);
      if (!active) return;
      setAutoAdvance(settings.autoAdvance);
      setQueue([...next.due, ...next.fresh]);
      setPhase(next.due.length + next.fresh.length > 0 ? 'writing' : 'done');
    })().catch((e: unknown) => {
      if (!active) return;
      setError(e instanceof Error ? e.message : String(e));
      setPhase('error');
    });
    return () => {
      active = false;
    };
  }, [params.source]);

  // Load the current kanji's details and prefetch the next one.
  useEffect(() => {
    for (const next of queue.slice(index, index + 2)) {
      if (requested.current.has(next.literal)) continue;
      requested.current.add(next.literal);
      getKanjiDetails(next.literal)
        .then((loaded) => {
          if (loaded) setDetails((map) => new Map(map).set(next.literal, loaded));
        })
        .catch(() => requested.current.delete(next.literal));
    }
  }, [queue, index]);

  const item = queue[index];
  const kanji = item ? details.get(item.literal) : undefined;

  useEffect(() => {
    if (kanji) shownAt.current = Date.now();
  }, [kanji]);

  const advance = useCallback(() => {
    setGraded(null);
    setRevealed(false);
    setHintUsed(false);
    setDrawn(0);
    if (index + 1 >= queue.length) setPhase('done');
    else setIndex(index + 1);
  }, [index, queue.length]);

  const grade = async (passed: boolean) => {
    if (!item || saving) return;
    setSaving(true);
    try {
      const result = await recordWritingReview(item.id, passed, {
        durationMs: Date.now() - shownAt.current,
        hintUsed,
      });
      const entry = { ...result, literal: item.literal, passed };
      setResults((r) => [...r, entry]);
      notifyProgressChanged();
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
            <Text style={[styles.body, { color: colors.vermilion }]}>{error}</Text>
            <PrimaryButton label="Close" onPress={close} />
          </>
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )}
      </View>
    );
  }

  if (phase === 'done') {
    return <Summary results={results} paddingTop={insets.top} onClose={close} />;
  }

  const example = kanji ? pickExampleWord(kanji.words, kanji.literal) : null;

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
          <X color={colors.textSecondary} size={26} />
        </Pressable>
        <Text style={[styles.progress, { color: colors.textSecondary }]}>
          {index + 1} / {queue.length}
        </Text>
        <Pressable
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setRevealed(true);
          }}
          disabled={revealed || !kanji}
          hitSlop={10}
          accessibilityRole="button"
          style={[styles.reveal, { backgroundColor: colors.indigo, opacity: revealed || !kanji ? 0.35 : 1 }]}
        >
          <Text style={styles.revealLabel}>Reveal</Text>
        </Pressable>
      </View>

      {/* Prompt: everything but the kanji itself (until revealed) */}
      <View style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {kanji ? (
          <>
            <View style={styles.promptTop}>
              {revealed ? <Text style={[styles.answer, { color: colors.text }]}>{kanji.literal}</Text> : null}
              <View style={styles.promptText}>
                <Text style={[styles.status, { color: item.leitnerBox === null ? colors.indigo : colors.textSecondary }]}>
                  {item.leitnerBox === null ? 'New kanji' : `Box ${item.leitnerBox} · ${leitnerName(item.leitnerBox)}`}
                </Text>
                <Text style={[styles.meaning, { color: colors.text }]} numberOfLines={2}>
                  {kanji.meanings.slice(0, 3).join(', ')}
                </Text>
                <Text style={[styles.readings, { color: colors.textSecondary }]} numberOfLines={1}>
                  {[...kanji.onyomi.slice(0, 3), ...kanji.kunyomi.slice(0, 3)].join('、')}
                </Text>
              </View>
            </View>
            {example ? (
              <View style={styles.example}>
                <RubyText
                  segments={revealed ? example.furigana : maskKanji(example.furigana, kanji.literal)}
                  fontSize={20}
                  highlight={revealed ? kanji.literal : MASK}
                />
                <Text style={[styles.exampleMeaning, { color: colors.textSecondary }]} numberOfLines={1}>
                  {example.meaning}
                </Text>
              </View>
            ) : null}
          </>
        ) : (
          <ActivityIndicator color={colors.indigo} />
        )}
      </View>

      {kanji ? (
        <WritingBoard
          key={kanji.literal}
          strokePaths={kanji.strokePaths}
          size={canvasSize}
          revealed={revealed}
          locked={revealed}
          onHint={() => {
            if (!revealed) setHintUsed(true);
          }}
          onDrawnCountChange={setDrawn}
        />
      ) : null}

      <View style={styles.footer}>
        {graded ? (
          <View style={styles.resultRow}>
            <Text style={[styles.resultText, { color: graded.passed ? colors.sage : colors.vermilion }]}>
              {graded.from === null ? 'New' : `Box ${graded.from}`} → Box {graded.to} · {leitnerName(graded.to)}
              {'\n'}
              <Text style={{ color: colors.textSecondary }}>
                Next review {intervalText(LEITNER_INTERVAL_DAYS[graded.to])}
              </Text>
            </Text>
            <PrimaryButton label={index + 1 >= queue.length ? 'Finish' : 'Next'} onPress={advance} icon />
          </View>
        ) : revealed ? (
          <>
            <Text style={[styles.question, { color: colors.textSecondary }]}>
              {[
                'Did you write it correctly, in the right order?',
                kanji && drawn !== kanji.strokeCount ? `You drew ${drawn} of ${kanji.strokeCount} strokes.` : null,
                hintUsed ? 'You used a hint.' : null,
              ]
                .filter(Boolean)
                .join(' ')}
            </Text>
            <View style={styles.gradeRow}>
              <GradeButton label="Fail · Again" color={colors.vermilion} disabled={saving} onPress={() => void grade(false)} />
              <GradeButton label="Pass" color={colors.sage} disabled={saving} onPress={() => void grade(true)} />
            </View>
          </>
        ) : (
          <Text style={[styles.question, { color: colors.textSecondary }]}>
            Write the kanji, then tap Reveal to compare.
          </Text>
        )}
      </View>
    </View>
  );
}

function GradeButton({
  label,
  color,
  onPress,
  disabled,
}: {
  label: string;
  color: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.grade, { backgroundColor: color, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }]}
    >
      <Text style={styles.gradeLabel}>{label}</Text>
    </Pressable>
  );
}

function PrimaryButton({ label, onPress, icon = false }: { label: string; onPress: () => void; icon?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.primary, { backgroundColor: colors.indigo, opacity: pressed ? 0.8 : 1 }]}
    >
      <Text style={styles.gradeLabel}>{label}</Text>
      {icon ? <ChevronRight color="#FFFFFF" size={18} /> : null}
    </Pressable>
  );
}

function Summary({ results, paddingTop, onClose }: { results: Graded[]; paddingTop: number; onClose: () => void }) {
  const { colors } = useTheme();
  const passed = results.filter((r) => r.passed);
  const failed = results.filter((r) => !r.passed);
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.summary, { paddingTop: paddingTop + Spacing.xl }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <Text style={[styles.summaryTitle, { color: colors.text }]}>
        {results.length === 0 ? 'Nothing to review' : 'Session complete'}
      </Text>
      {results.length === 0 ? (
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          No kanji are due here, and today&apos;s new kanji are done. Come back tomorrow, or raise the daily new
          kanji limit on the Review tab.
        </Text>
      ) : (
        <>
          <View style={styles.summaryCounts}>
            <View style={styles.summaryCount}>
              <Text style={[styles.summaryValue, { color: colors.sage }]}>{passed.length}</Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>passed</Text>
            </View>
            <View style={styles.summaryCount}>
              <Text style={[styles.summaryValue, { color: colors.vermilion }]}>{failed.length}</Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>back to Box 1</Text>
            </View>
          </View>
          {failed.length > 0 ? (
            <Text style={[styles.failedList, { color: colors.text }]}>{failed.map((r) => r.literal).join(' ')}</Text>
          ) : null}
        </>
      )}
      <PrimaryButton label="Done" onPress={onClose} />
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
    fontSize: 44,
  },
  status: {
    fontFamily: Fonts.latin,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: 18,
    fontWeight: '500',
  },
  readings: {
    fontFamily: Fonts.ui,
    fontSize: 14,
  },
  example: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  exampleMeaning: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: 13,
    paddingBottom: 4,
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
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 12,
  },
  gradeLabel: {
    color: '#FFFFFF',
    fontFamily: Fonts.latin,
    fontSize: 17,
    fontWeight: '600',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  resultText: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: 14,
    paddingHorizontal: Spacing.lg,
    borderRadius: 12,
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
    alignItems: 'stretch',
  },
  summaryTitle: {
    fontFamily: Fonts.uiBold,
    fontSize: 24,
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
  failedList: {
    fontFamily: Fonts.kanji,
    fontSize: 28,
    textAlign: 'center',
    letterSpacing: 6,
  },
});
