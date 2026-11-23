import { Volume2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FilledButton } from '@/components/FilledButton';
import { SquishPressable } from '@/components/Motion';
import { QuizChoices } from '@/components/QuizChoices';
import { RubyText } from '@/components/RubyText';
import { withNa } from '@/components/RubyWord';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { ListeningItem } from '@/types/review';
import { speakJapanese } from '@/utils/speech';

import type { QuestionProps } from './question';

/** Speed factor for "Slower" replays. */
const SLOW = 0.6;

/**
 * Listening: the word is spoken as it appears; pick it among four written words. Meanings show under the choices on
 * easy; once answered every choice shows its reading.
 */
export function ListeningQuestion({ item, header, last, onAnswer, onNext }: QuestionProps<ListeningItem>) {
  const { colors } = useTheme();
  const [chosen, setChosen] = useState<string | null>(null);
  const answered = chosen !== null;

  useEffect(() => {
    void speakJapanese(item.word.reading);
  }, [item]);

  const choose = (key: string) => {
    if (answered) return;
    setChosen(key);
    onAnswer({ correct: key === String(item.word.id) });
  };

  return (
    <View style={styles.column}>
      {header}
      <View style={[styles.prompt, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {answered ? (
          <>
            <RubyText segments={item.word.furigana} fontSize={Type.display} />
            <Text style={[styles.meaning, { color: colors.textSecondary }]} numberOfLines={2}>
              {item.word.meaning}
            </Text>
          </>
        ) : (
          <>
            <SquishPressable
              onPress={() => void speakJapanese(item.word.reading)}
              accessibilityRole="button"
              accessibilityLabel="Play again"
              style={[styles.play, { backgroundColor: colors.indigoSoft }]}
            >
              <Volume2 color={colors.indigo} size={IconSize.lg} />
            </SquishPressable>
            <Pressable
              onPress={() => void speakJapanese(item.word.reading, { slower: SLOW })}
              accessibilityRole="button"
              accessibilityLabel="Play slower"
              style={({ pressed }) => [styles.slow, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
            >
              <Text style={[styles.slowLabel, { color: colors.indigoText }]} maxFontSizeMultiplier={MaxScale.label}>
                Slower
              </Text>
            </Pressable>
          </>
        )}
      </View>

      <QuizChoices
        options={item.choices.map((word) => ({
          key: String(word.id),
          label: withNa(word.word, word.conjugation),
          detail: answered ? word.reading : item.level === 'easy' ? word.meaning : undefined,
        }))}
        answerKey={String(item.word.id)}
        chosenKey={chosen}
        onChoose={choose}
        variant="kanji"
      />

      <View style={styles.footer}>
        {answered ? (
          <FilledButton label={last ? 'Finish' : 'Next'} color={colors.amber} onPress={onNext} chevron />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  column: {
    flex: 1,
    gap: Spacing.md,
  },
  prompt: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.lg,
    gap: Spacing.xs,
    alignItems: 'center',
    minHeight: 180,
    justifyContent: 'center',
  },
  play: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slow: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slowLabel: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
  },
  meaning: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    lineHeight: 21,
    textAlign: 'center',
  },
  footer: {
    marginTop: 'auto',
  },
});
