import * as Haptics from 'expo-haptics';
import { Stack, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AudioButton } from '@/components/AudioButton';
import { FeedbackBurst, nextBurst, type Burst } from '@/components/Celebrate';
import { DrillSummary } from '@/components/DrillSummary';
import { FilledButton } from '@/components/FilledButton';
import { QuizChoices } from '@/components/QuizChoices';
import { RubyWord, withNa } from '@/components/RubyWord';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getDrillSettings, getReadingDrill } from '@/services/db';
import type { DrillDifficulty, ReadingItem } from '@/types/review';
import { speakJapanese } from '@/utils/speech';

const QUESTIONS_PER_DRILL = 10;

type Phase = 'loading' | 'error' | 'asking' | 'done';

/**
 * Reading drill (practice only, no scheduling): a word written in kanji you have started; choose how
 * it is read. The meaning is shown as a hint except on hard; the answer is spoken with its furigana.
 */
export default function ReadingDrillScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<ReadingItem[]>([]);
  const [difficulty, setDifficulty] = useState<DrillDifficulty>('easy');
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const [burst, setBurst] = useState<Burst | null>(null);

  useEffect(() => {
    let active = true;
    getDrillSettings()
      .then(async (settings) => ({ settings, drill: await getReadingDrill(QUESTIONS_PER_DRILL, settings.difficulty) }))
      .then(({ settings, drill }) => {
        if (!active) return;
        setDifficulty(settings.difficulty);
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

  const choose = (reading: string) => {
    if (!item || chosen !== null) return;
    const correct = reading === item.word.reading;
    void Haptics.notificationAsync(
      correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
    );
    setChosen(reading);
    setBurst((b) => nextBurst(b, correct, index));
    if (correct) setCorrectCount((n) => n + 1);
    else setMissed((m) => [...m, `${withNa(item.word.word, item.word.conjugation)}（${item.word.reading}）`]);
    void speakJapanese(item.word.reading);
  };

  const next = () => {
    setChosen(null);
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
    return (
      <DrillSummary
        correct={correctCount}
        total={items.length}
        emptyText="Review some kanji first."
        missed={missed}
        paddingTop={insets.top}
        onClose={close}
      />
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
        <Pressable
          onPress={close}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="End drill"
          style={({ pressed }) => ({ opacity: pressed ? PRESSED_OPACITY : 1 })}
        >
          <X color={colors.textSecondary} size={IconSize.lg} />
        </Pressable>
        <View style={styles.headerMiddle}>
          <Text
            style={[styles.progress, { color: colors.textSecondary }]}
            accessibilityLabel={`Question ${index + 1} of ${items.length}`}
          >
            {index + 1} / {items.length}
          </Text>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <View style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {answered ? (
          <View style={styles.answerRow}>
            <RubyWord segments={item.word.furigana} conjugation={item.word.conjugation} fontSize={44} />
            <AudioButton text={item.word.reading} size={IconSize.lg} />
          </View>
        ) : (
          <Text style={[styles.word, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.display}>
            {item.word.word}
            {item.word.conjugation === 'adj-na' ? <Text style={{ color: colors.amberText }}>な</Text> : null}
          </Text>
        )}
        {difficulty !== 'hard' || answered ? (
          <Text style={[styles.meaning, { color: colors.textSecondary }]} numberOfLines={2}>
            {item.word.meaning}
          </Text>
        ) : null}
      </View>

      <QuizChoices
        options={item.choices.map((reading) => ({ key: reading, label: item.choicesNa ? withNa(reading, item.word.conjugation) : reading }))}
        answerKey={item.word.reading}
        chosenKey={chosen}
        onChoose={choose}
        variant="kana"
      />

      <View style={styles.footer}>
        {answered ? (
          <FilledButton label={index + 1 >= items.length ? 'Finish' : 'Next'} onPress={next} chevron />
        ) : (
          <Text style={[styles.question, { color: colors.textSecondary }]}>How is this word read?</Text>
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
  headerSpacer: {
    width: IconSize.lg,
  },
  progress: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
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
  answerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  word: {
    fontFamily: Fonts.kanji,
    fontSize: 56,
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    textAlign: 'center',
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
  body: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
});
