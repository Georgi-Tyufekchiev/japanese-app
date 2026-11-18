import * as Haptics from 'expo-haptics';
import { Stack, useRouter } from 'expo-router';
import { Volume2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ComboBadge, FeedbackBurst, nextBurst, type Burst } from '@/components/Celebrate';
import { DrillSummary } from '@/components/DrillSummary';
import { FilledButton } from '@/components/FilledButton';
import { QuizChoices } from '@/components/QuizChoices';
import { withNa } from '@/components/RubyWord';
import { RubyText } from '@/components/RubyText';
import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { getDrillSettings, getListeningDrill } from '@/services/db';
import type { DrillDifficulty, ListeningItem } from '@/types/review';
import { speakJapanese } from '@/utils/speech';

const QUESTIONS_PER_DRILL = 10;
/** Speed factor for "Slower" replays. */
const SLOW = 0.6;

type Phase = 'loading' | 'error' | 'asking' | 'done';

/**
 * Listening drill (practice only, no scheduling): a word made of kanji you have started is spoken;
 * pick it among four written words. Meanings are shown under the options on easy; after answering,
 * every option shows its reading.
 */
export default function ListeningDrillScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<ListeningItem[]>([]);
  const [difficulty, setDifficulty] = useState<DrillDifficulty>('easy');
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const [burst, setBurst] = useState<Burst | null>(null);
  const [combo, setCombo] = useState(0);

  useEffect(() => {
    let active = true;
    getDrillSettings()
      .then(async (settings) => ({ settings, drill: await getListeningDrill(QUESTIONS_PER_DRILL, settings.difficulty) }))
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

  // Each new word is spoken as soon as it appears.
  useEffect(() => {
    if (phase === 'asking' && item) void speakJapanese(item.word.reading);
  }, [phase, item]);

  const choose = (key: string) => {
    if (!item || chosen !== null) return;
    const correct = key === String(item.word.id);
    void Haptics.notificationAsync(
      correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
    );
    setChosen(key);
    setBurst((b) => nextBurst(b, correct, index));
    setCombo((c) => (correct ? c + 1 : 0));
    if (correct) setCorrectCount((n) => n + 1);
    else setMissed((m) => [...m, `${withNa(item.word.word, item.word.conjugation)}（${item.word.reading}）`]);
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
        emptyText="Listening questions use words made of kanji you have started. Review some kanji first, then come back."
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
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="End drill">
          <X color={colors.textSecondary} size={IconSize.lg} />
        </Pressable>
        <View style={styles.headerMiddle}>
          <Text style={[styles.progress, { color: colors.textSecondary }]}>
            {index + 1} / {items.length}
          </Text>
          <ComboBadge count={combo} />
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <View style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {answered ? (
          <>
            <RubyText segments={item.word.furigana} fontSize={40} />
            <Text style={[styles.meaning, { color: colors.textSecondary }]} numberOfLines={2}>
              {item.word.meaning}
            </Text>
          </>
        ) : (
          <>
            <Pressable
              onPress={() => void speakJapanese(item.word.reading)}
              accessibilityRole="button"
              accessibilityLabel="Play the word again"
              style={({ pressed }) => [
                styles.play,
                { backgroundColor: colors.indigoSoft, transform: [{ scale: pressed ? 0.94 : 1 }] },
              ]}
            >
              <Volume2 color={colors.indigo} size={40} />
            </Pressable>
            <Pressable
              onPress={() => void speakJapanese(item.word.reading, { slower: SLOW })}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Play the word slower"
            >
              <Text style={[styles.slow, { color: colors.indigoText }]}>Slower</Text>
            </Pressable>
          </>
        )}
      </View>

      <QuizChoices
        options={item.choices.map((word) => ({
          key: String(word.id),
          label: withNa(word.word, word.conjugation),
          detail: answered ? word.reading : difficulty === 'easy' ? word.meaning : undefined,
        }))}
        answerKey={String(item.word.id)}
        chosenKey={chosen}
        onChoose={choose}
        variant="kanji"
      />

      <View style={styles.footer}>
        {answered ? (
          <FilledButton label={index + 1 >= items.length ? 'Finish' : 'Next'} onPress={next} chevron />
        ) : (
          <Text style={[styles.question, { color: colors.textSecondary }]}>Which word did you hear?</Text>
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
    width: 26,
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
  play: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slow: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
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
