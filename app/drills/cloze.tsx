import * as Haptics from 'expo-haptics';
import { Stack, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WritingBoard } from '@/components/canvas/WritingBoard';
import { ComboBadge, FeedbackBurst, nextBurst, Stamp, type Burst } from '@/components/Celebrate';
import { FilledButton } from '@/components/FilledButton';
import { RubyText } from '@/components/RubyText';
import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import { useCanvasFit } from '@/hooks/useCanvasSize';
import { useTheme } from '@/hooks/useTheme';
import { getClozeDrill, getDrillSettings } from '@/services/db';
import type { ClozeItem } from '@/types/review';
import { sessionStamp } from '@/utils/encouragement';
import { MASK, maskKanji } from '@/utils/reviewPrompt';

const QUESTIONS_PER_DRILL = 10;
/** Header, prompt and footer around the board in write mode: the estimate until they have been measured. */
const SCREEN_CHROME = 300;
/** Measured around the canvas in write mode; the board reports its own controls. */
const FIT_PARTS = ['header', 'prompt', 'board', 'footer'] as const;
/** The three gaps between header, prompt, board and footer, and the padding under the footer. */
const FIT_SPACING = Spacing.sm * 4;

type Phase = 'loading' | 'error' | 'asking' | 'done';
type Mode = 'choose' | 'write';

/**
 * Cloze drill (practice only, no scheduling): a word or example sentence with one kanji hidden. Pick it
 * from four options, or write it and self-check. Uses kanji the learner has started; the difficulty
 * setting decides how alike the options look and how hard the sentences are.
 */
export default function ClozeDrillScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<ClozeItem[]>([]);
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<Mode>('choose');
  // The chosen option (choose mode), or whether the written answer was right (write mode).
  const [answer, setAnswer] = useState<{ correct: boolean; chosen?: string } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [missed, setMissed] = useState<string[]>([]);
  const [correctCount, setCorrectCount] = useState(0);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [combo, setCombo] = useState(0);
  // In write mode the canvas takes what the measured header, prompt, board controls and footer leave (Dynamic Type).
  const {
    size: canvasSize,
    measure,
    report,
  } = useCanvasFit({
    parts: FIT_PARTS,
    spacing: FIT_SPACING,
    estimate: SCREEN_CHROME,
    step: `${index}:${mode}`,
  });
  const reportBoard = useCallback((height: number) => report('board', height), [report]);
  // The prompt may scroll on a short screen at large text sizes, so its content (not its frame) is measured.
  const reportPrompt = useCallback(
    (_width: number, height: number) => report('prompt', height + StyleSheet.hairlineWidth * 2),
    [report],
  );

  useEffect(() => {
    let active = true;
    getDrillSettings()
      .then((settings) => getClozeDrill(QUESTIONS_PER_DRILL, settings.difficulty))
      .then((drill) => {
        if (!active) return;
        setItems(drill);
        setPhase(drill.length > 0 ? 'asking' : 'done');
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
  const item = items[index];

  const answerWith = (correct: boolean, chosen?: string) => {
    if (!item || answer) return;
    void Haptics.notificationAsync(
      correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
    );
    setAnswer({ correct, chosen });
    setBurst((b) => nextBurst(b, correct, index));
    setCombo((c) => (correct ? c + 1 : 0));
    if (correct) setCorrectCount((n) => n + 1);
    else setMissed((m) => [...m, item.target.literal]);
  };

  const next = () => {
    setAnswer(null);
    setRevealed(false);
    if (index + 1 >= items.length) setPhase('done');
    else setIndex(index + 1);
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
    const stamp = sessionStamp(correctCount, items.length);
    return (
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={[styles.summary, { paddingTop: insets.top + Spacing.xl }]}
      >
        <Stack.Screen options={{ headerShown: false }} />
        <Text style={[styles.summaryTitle, { color: colors.text }]}>
          {items.length === 0 ? 'Nothing to practise yet' : `${correctCount} / ${items.length} correct`}
        </Text>
        {stamp ? <Stamp phrase={stamp} /> : null}
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          {items.length === 0
            ? 'Cloze questions use kanji you have started writing. Review some kanji first, then come back.'
            : missed.length > 0
              ? 'Worth another look:'
              : 'Every gap filled correctly.'}
        </Text>
        {missed.length > 0 ? <Text style={[styles.missed, { color: colors.text }]}>{missed.join(' ')}</Text> : null}
        <FilledButton label="Done" onPress={close} />
      </ScrollView>
    );
  }

  const target = item.target.literal;
  const answered = answer !== null;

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
          <Text style={[styles.progress, { color: colors.textSecondary }]}>
            {index + 1} / {items.length}
          </Text>
          <ComboBadge count={combo} />
        </View>
        <Pressable
          onPress={() => {
            setMode(mode === 'choose' ? 'write' : 'choose');
            setRevealed(false);
          }}
          disabled={answered}
          hitSlop={10}
          accessibilityRole="button"
          style={[styles.modeToggle, { borderColor: colors.indigo, opacity: answered ? 0.35 : 1 }]}
        >
          <Text style={[styles.modeLabel, { color: colors.indigoText }]}>{mode === 'choose' ? 'Write it' : 'Choose'}</Text>
        </Pressable>
      </View>

      {/* Prompt */}
      <ScrollView
        style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}
        contentContainerStyle={styles.promptContent}
        onContentSizeChange={reportPrompt}
        alwaysBounceVertical={false}
      >
        {item.sentence ? (
          <>
            <Text style={[styles.sentence, { color: colors.text }]}>
              {answered
                ? item.sentence.masked.split(MASK).join(target)
                : item.sentence.masked.split(MASK).flatMap((part, i) =>
                    i === 0
                      ? [part]
                      : [
                          <Text key={i} style={{ color: colors.indigoText }}>
                            {MASK}
                          </Text>,
                          part,
                        ],
                  )}
            </Text>
            <Text style={[styles.english, { color: colors.textSecondary }]}>{item.sentence.english}</Text>
            <View style={styles.wordRow}>
              <RubyText
                segments={answered ? item.word.furigana : maskKanji(item.word.furigana, target)}
                fontSize={Type.lg}
                highlight={answered ? target : MASK}
              />
              <Text style={[styles.wordMeaning, { color: colors.textSecondary }]} numberOfLines={1}>
                {item.word.meaning}
              </Text>
            </View>
          </>
        ) : (
          <>
            <RubyText
              segments={answered ? item.word.furigana : maskKanji(item.word.furigana, target)}
              fontSize={34}
              highlight={answered ? target : MASK}
            />
            <Text style={[styles.english, { color: colors.textSecondary }]}>{item.word.meaning}</Text>
          </>
        )}
        {answered ? (
          <Text style={[styles.targetMeaning, { color: colors.textSecondary }]}>
            {target} · {item.target.meanings.slice(0, 3).join(', ')}
          </Text>
        ) : null}
      </ScrollView>

      {mode === 'choose' ? (
        <View style={styles.choices}>
          {item.choices.map((choice) => {
            const isTarget = choice === target;
            const isChosen = answer?.chosen === choice;
            const borderColor = !answered
              ? colors.border
              : isTarget
                ? colors.sage
                : isChosen
                  ? colors.vermilion
                  : colors.border;
            return (
              <Pressable
                key={choice}
                onPress={() => answerWith(isTarget, choice)}
                disabled={answered}
                accessibilityRole="button"
                accessibilityLabel={`Choose ${choice}`}
                style={({ pressed }) => [
                  styles.choice,
                  {
                    borderColor,
                    backgroundColor: pressed ? colors.border : colors.surface,
                    borderWidth: answered && (isTarget || isChosen) ? 2 : StyleSheet.hairlineWidth,
                    opacity: answered && !isTarget && !isChosen ? 0.5 : 1,
                  },
                ]}
              >
                <Text style={[styles.choiceText, { color: colors.text }]}>{choice}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <WritingBoard
          key={item.target.id}
          strokePaths={item.target.strokePaths}
          size={canvasSize}
          revealed={revealed}
          locked={revealed}
          onChromeHeight={reportBoard}
        />
      )}

      <View style={styles.footer} onLayout={measure('footer')}>
        {answered ? (
          <FilledButton label={index + 1 >= items.length ? 'Finish' : 'Next'} onPress={next} chevron />
        ) : mode === 'write' && revealed ? (
          <View style={styles.gradeRow}>
            <FilledButton label="Missed" color={colors.vermilion} onPress={() => answerWith(false)} style={styles.grade} />
            <FilledButton label="Got it" color={colors.sage} onPress={() => answerWith(true)} style={styles.grade} />
          </View>
        ) : mode === 'write' ? (
          <FilledButton label="Reveal" onPress={() => setRevealed(true)} />
        ) : (
          <Text style={[styles.question, { color: colors.textSecondary }]}>
            Which kanji fills the gap? Tap “Write it” to answer by hand instead.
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
    gap: Spacing.md,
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
  modeToggle: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  modeLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  prompt: {
    flexGrow: 0,
    flexShrink: 1,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  promptContent: {
    padding: Spacing.md,
    gap: Spacing.sm,
    alignItems: 'center',
  },
  sentence: {
    fontFamily: Fonts.ui,
    fontSize: Type.xl,
    lineHeight: 33,
    textAlign: 'center',
  },
  english: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    textAlign: 'center',
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  wordMeaning: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    paddingBottom: 3,
  },
  targetMeaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  choice: {
    width: '48.5%',
    aspectRatio: 1.6,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceText: {
    fontFamily: Fonts.kanji,
    fontSize: 48,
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
