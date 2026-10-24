import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AudioButton } from '@/components/AudioButton';
import { ComboBadge, FeedbackBurst, nextBurst, type Burst } from '@/components/Celebrate';
import { DrillSummary } from '@/components/DrillSummary';
import { FilledButton } from '@/components/FilledButton';
import { QuizChoices } from '@/components/QuizChoices';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { NUMBER_KINDS, numberQuiz, type NumberKind, type NumberQuestion } from '@/utils/numbers';
import { speakJapanese } from '@/utils/speech';

const QUESTIONS_PER_ROUND = 10;

/**
 * Numbers quiz (practice only, no scheduling): counters (3本), times (4時15分), dates (4月8日) and prices
 * (1,500円); choose the reading among four, where the wrong ones are the usual slips (さんほん, よんじ).
 * `?kinds=counters,time` preselects the kinds.
 */
export default function NumbersDrillScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ kinds?: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const initial = (params.kinds ?? '').split(',').filter((k): k is NumberKind => NUMBER_KINDS.some((n) => n.kind === k));
  const [kinds, setKinds] = useState<NumberKind[]>(initial.length > 0 ? initial : NUMBER_KINDS.map((k) => k.kind));
  const [questions, setQuestions] = useState<NumberQuestion[]>(() => numberQuiz(kinds, QUESTIONS_PER_ROUND));
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [combo, setCombo] = useState(0);
  const [done, setDone] = useState(false);

  const close = () => router.back();
  const question = questions[index];

  const restart = (nextKinds: NumberKind[]) => {
    setKinds(nextKinds);
    setQuestions(numberQuiz(nextKinds, QUESTIONS_PER_ROUND));
    setIndex(0);
    setChosen(null);
    setCorrectCount(0);
    setMissed([]);
    setCombo(0);
    setDone(false);
  };

  const toggleKind = (kind: NumberKind) => {
    const next = kinds.includes(kind) ? kinds.filter((k) => k !== kind) : [...kinds, kind];
    if (next.length > 0) restart(next);
  };

  const choose = (reading: string) => {
    if (!question || chosen !== null) return;
    const correct = question.accepted.includes(reading);
    void Haptics.notificationAsync(
      correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
    );
    setChosen(reading);
    setBurst((b) => nextBurst(b, correct, index));
    setCombo((c) => (correct ? c + 1 : 0));
    if (correct) setCorrectCount((n) => n + 1);
    else setMissed((m) => [...m, `${question.prompt}（${question.answer}）`]);
    void speakJapanese(question.answer);
  };

  const next = () => {
    setChosen(null);
    if (index + 1 >= questions.length) setDone(true);
    else setIndex(index + 1);
  };

  if (done || !question) {
    return (
      <View style={[styles.summary, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <DrillSummary
          correct={correctCount}
          total={questions.length}
          emptyText="Pick at least one kind of question."
          missed={missed}
          paddingTop={insets.top}
          onClose={close}
        />
        <View style={[styles.again, { paddingBottom: insets.bottom + Spacing.md }]}>
          <FilledButton label="Another round" variant="outline" onPress={() => restart(kinds)} />
        </View>
      </View>
    );
  }

  const answered = chosen !== null;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.sm },
      ]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="End quiz">
          <X color={colors.textSecondary} size={26} />
        </Pressable>
        <View style={styles.headerMiddle}>
          <Text style={[styles.progress, { color: colors.textSecondary }]}>
            {index + 1} / {questions.length}
          </Text>
          <ComboBadge count={combo} />
        </View>
        <View style={styles.headerSpacer} />
      </View>

      {index === 0 && !answered ? (
        <View style={styles.kinds} accessibilityRole="toolbar">
          {NUMBER_KINDS.map(({ kind, label }) => {
            const on = kinds.includes(kind);
            return (
              <Pressable
                key={kind}
                onPress={() => toggleKind(kind)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={[
                  styles.kind,
                  { backgroundColor: on ? colors.amber : colors.surface, borderColor: on ? colors.amber : colors.border },
                ]}
              >
                <Text style={[styles.kindLabel, { color: on ? colors.onAccent : colors.text }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.promptText, { color: colors.text }]} adjustsFontSizeToFit numberOfLines={1}>
          {question.prompt}
        </Text>
        <Text style={[styles.hint, { color: colors.textSecondary }]}>{question.hint}</Text>
        {answered ? (
          <View style={styles.answerRow}>
            <Text style={[styles.answer, { color: colors.sage }]}>{question.answer}</Text>
            <AudioButton text={question.answer} size={22} />
          </View>
        ) : null}
      </View>

      <QuizChoices
        options={question.choices.map((reading) => ({ key: reading, label: reading }))}
        answerKey={question.answer}
        chosenKey={chosen}
        onChoose={choose}
        variant="kana"
      />

      <View style={styles.footer}>
        {answered ? (
          <>
            <Text style={[styles.explain, { color: colors.textSecondary }]}>{question.explain}</Text>
            {question.accepted.length > 1 ? (
              <Text style={[styles.explain, { color: colors.textSecondary }]}>
                Also right: {question.accepted.slice(1).join('、')}
              </Text>
            ) : null}
            <FilledButton label={index + 1 >= questions.length ? 'Finish' : 'Next'} onPress={next} chevron />
          </>
        ) : (
          <Text style={[styles.question, { color: colors.textSecondary }]}>How is it read?</Text>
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
  summary: {
    flex: 1,
  },
  again: {
    paddingHorizontal: Spacing.md,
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
  headerSpacer: {
    width: 26,
  },
  progress: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  kinds: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'center',
  },
  kind: {
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
  },
  kindLabel: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
  },
  prompt: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.lg,
    gap: Spacing.sm,
    alignItems: 'center',
    minHeight: 180,
    justifyContent: 'center',
  },
  promptText: {
    fontFamily: Fonts.kanji,
    fontSize: 52,
  },
  hint: {
    fontFamily: Fonts.latin,
    fontSize: 15,
    textAlign: 'center',
  },
  answerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  answer: {
    fontFamily: Fonts.ui,
    fontSize: 22,
  },
  footer: {
    marginTop: 'auto',
    gap: Spacing.sm,
  },
  explain: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    lineHeight: 20,
  },
  question: {
    fontFamily: Fonts.latin,
    fontSize: 13,
    textAlign: 'center',
  },
});
