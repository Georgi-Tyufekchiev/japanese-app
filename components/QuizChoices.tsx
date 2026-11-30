import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { RubyText } from '@/components/RubyText';
import { Fonts, MaxScale, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { FuriganaSegment } from '@/types/kanji';

export interface QuizOption {
  key: string;
  label: string;
  /** Smaller line under the label, e.g. the meaning on easy. */
  detail?: string;
  /**
   * The label with its readings: drawn with furigana over its kanji (a grammar drill's forms) instead of the plain
   * label, a size smaller so a long form fits on one line. Options without it keep the plain label.
   */
  furigana?: FuriganaSegment[];
}

interface QuizChoicesProps {
  options: QuizOption[];
  answerKey: string;
  /** The option picked, or null while unanswered. */
  chosenKey: string | null;
  onChoose: (key: string) => void;
  /** Kana answers (readings) or written words (kanji). */
  variant: 'kana' | 'kanji';
  /** `large` draws kanji at 48 so lookalikes can be told apart (Fill the gap); only for the kanji variant. */
  size?: 'default' | 'large';
}

/**
 * Four answers in a 2x2 grid. Once one is chosen the right answer turns green, a wrong pick red,
 * and the rest fade.
 */
export function QuizChoices({ options, answerKey, chosenKey, onChoose, variant, size = 'default' }: QuizChoicesProps) {
  const { colors } = useTheme();
  const answered = chosenKey !== null;
  const labelStyle: TextStyle = variant === 'kana' ? styles.kana : size === 'large' ? styles.kanjiLarge : styles.kanji;
  return (
    <View style={styles.grid}>
      {options.map((option) => {
        const isAnswer = option.key === answerKey;
        const isChosen = option.key === chosenKey;
        const highlight = answered && (isAnswer || isChosen);
        const color = !answered ? colors.text : isAnswer ? colors.sage : isChosen ? colors.vermilion : colors.text;
        const textColor = !answered ? colors.text : isAnswer ? colors.sageText : isChosen ? colors.vermilionText : colors.text;
        return (
          <Pressable
            key={option.key}
            onPress={() => onChoose(option.key)}
            disabled={answered}
            accessibilityRole="button"
            accessibilityLabel={`${option.label}${option.detail ? `, ${option.detail}` : ''}`}
            style={({ pressed }) => [
              styles.choice,
              {
                borderColor: highlight ? color : colors.border,
                borderWidth: highlight ? 2 : StyleSheet.hairlineWidth,
                backgroundColor: highlight
                  ? isAnswer
                    ? colors.sageSoft
                    : colors.vermilionSoft
                  : pressed
                    ? colors.border
                    : colors.surface,
                opacity: answered && !highlight ? 0.45 : 1,
              },
            ]}
          >
            {option.furigana ? (
              <RubyText
                segments={option.furigana}
                fontSize={Type.lg}
                color={textColor}
                style={styles.ruby}
                maxFontSizeMultiplier={MaxScale.label}
              />
            ) : (
              <Text style={[labelStyle, { color: textColor }]} numberOfLines={1} adjustsFontSizeToFit>
                {option.label}
              </Text>
            )}
            {option.detail ? (
              <Text style={[styles.detail, { color: colors.textSecondary }]} numberOfLines={2}>
                {option.detail}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  choice: {
    width: '48.5%',
    minHeight: 96,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.sm,
    gap: 2,
  },
  ruby: {
    justifyContent: 'center',
  },
  kana: {
    fontFamily: Fonts.ui,
    fontSize: Type.xl,
  },
  kanji: {
    fontFamily: Fonts.kanji,
    fontSize: Type.xxl,
  },
  kanjiLarge: {
    fontFamily: Fonts.kanji,
    fontSize: 48, // kanji size
  },
  detail: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    textAlign: 'center',
  },
});
