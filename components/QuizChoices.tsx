import { Check, X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { RubyText } from '@/components/RubyText';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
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
  /** The option picked but not yet checked, where a Check button answers (number listening). */
  selectedKey?: string;
  /**
   * `large` draws kanji at 48 so lookalikes can be told apart (Fill the gap); `small` keeps short marks side by side
   * (weekdays).
   */
  size?: 'default' | 'large' | 'small';
}

/**
 * Answers as the workbook's tiles: outlined, at least 56 high, sharing the row and wrapping (two a row when each has
 * a line under it). Once one is chosen the right answer turns mint with a check, a wrong pick persimmon with a cross,
 * and the rest fade. The marks sit in a corner, so nothing moves when they appear.
 */
export function QuizChoices({ options, answerKey, chosenKey, onChoose, selectedKey, size = 'default' }: QuizChoicesProps) {
  const { colors } = useTheme();
  const answered = chosenKey !== null;
  const labelStyle: TextStyle = size === 'large' ? styles.kanjiLarge : styles.label;
  const detailed = options.some((o) => o.detail !== undefined);
  return (
    <View style={styles.bank}>
      {options.map((option) => {
        const isAnswer = option.key === answerKey;
        const isChosen = option.key === chosenKey;
        const selected = !answered && option.key === selectedKey;
        const result = !answered ? null : isAnswer ? 'right' : isChosen ? 'wrong' : null;
        const textColor =
          result === 'right' ? colors.sageText : result === 'wrong' ? colors.vermilionText : selected ? colors.indigoText : colors.text;
        const Mark = result === 'right' ? Check : X;
        const spokenResult = result === 'right' ? (isChosen ? ', right' : ', the answer') : result === 'wrong' ? ', your answer, wrong' : '';
        return (
          <Pressable
            key={option.key}
            onPress={() => onChoose(option.key)}
            disabled={answered}
            accessibilityRole="button"
            accessibilityLabel={`${option.label}${option.detail ? `, ${option.detail}` : ''}${spokenResult}`}
            accessibilityState={{ disabled: answered, selected: selected || isChosen }}
            style={({ pressed }) => [
              styles.choice,
              size === 'large' && styles.large,
              size === 'small' && styles.small,
              detailed && styles.half,
              {
                borderColor:
                  result === 'right' ? colors.sage : result === 'wrong' ? colors.vermilion : selected ? colors.indigo : colors.textSecondary,
                borderWidth: result || selected ? 2 : 1,
                backgroundColor:
                  result === 'right' ? colors.sageSoft : result === 'wrong' ? colors.vermilionSoft : selected ? colors.indigoSoft : colors.surface,
                opacity: pressed ? PRESSED_OPACITY : answered && !result ? 0.45 : 1,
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
              <Text style={[labelStyle, { color: textColor }]} maxFontSizeMultiplier={MaxScale.display}>
                {option.label}
              </Text>
            )}
            {option.detail ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{option.detail}</Text> : null}
            {result ? (
              <View style={styles.mark} pointerEvents="none">
                <Mark color={textColor} size={IconSize.sm} />
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bank: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  choice: {
    minHeight: 56,
    minWidth: 76,
    flexGrow: 1,
    maxWidth: '100%',
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    // Keeps the text clear of the corner mark.
    paddingHorizontal: Spacing.lg - Spacing.xs,
    paddingVertical: Spacing.sm,
    gap: 2,
  },
  large: {
    minHeight: 88,
    minWidth: 64,
    paddingHorizontal: Spacing.xs,
  },
  small: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Spacing.xs,
  },
  half: {
    flexBasis: '45%',
  },
  mark: {
    position: 'absolute',
    top: Spacing.xs,
    right: Spacing.xs,
  },
  ruby: {
    justifyContent: 'center',
  },
  label: {
    ...TextStyles.jpRow,
    textAlign: 'center',
  },
  kanjiLarge: {
    fontFamily: Fonts.kanji,
    fontSize: 48, // kanji size
  },
  detail: {
    ...TextStyles.meta,
    textAlign: 'center',
  },
});
