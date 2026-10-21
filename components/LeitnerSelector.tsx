import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, leitnerColor, Spacing, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { LEITNER_BOXES, LEITNER_RULE, leitnerDescription, leitnerName, type LeitnerStatus } from '@/types/kanji';

const OPTIONS: readonly LeitnerStatus[] = [null, ...LEITNER_BOXES];

interface LeitnerSelectorProps {
  value: LeitnerStatus;
  onChange: (value: LeitnerStatus) => void;
  disabled?: boolean;
}

/**
 * New, then Boxes 1-5 as coloured pills (the same colours as the Dashboard's staircase), with what the
 * selected box means underneath. A manual override of the writing box (not logged as a review).
 */
export function LeitnerSelector({ value, onChange, disabled = false }: LeitnerSelectorProps) {
  const { colors, isDark } = useTheme();
  const selectedColor = leitnerColor(value, isDark);
  return (
    <View style={styles.container}>
      <View style={styles.row} accessibilityRole="radiogroup">
        {OPTIONS.map((option) => {
          const selected = option === value;
          const color = leitnerColor(option, isDark);
          return (
            <Pressable
              key={option ?? 'new'}
              disabled={disabled}
              onPress={() => {
                if (selected) return;
                void Haptics.selectionAsync();
                onChange(option);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled }}
              accessibilityLabel={option === null ? 'New, never practised' : `Box ${option}, ${leitnerName(option)}`}
              style={({ pressed }) => [
                styles.pill,
                {
                  backgroundColor: selected ? color : withAlpha(color, 0.12),
                  borderColor: selected ? color : withAlpha(color, 0.35),
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                },
              ]}
            >
              <Text style={[styles.number, { color: selected ? (isDark ? '#14120F' : '#FFFFFF') : color }]}>
                {option === null ? '–' : option}
              </Text>
              <Text
                style={[styles.name, { color: selected ? (isDark ? '#14120F' : '#FFFFFF') : color }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {leitnerName(option)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.description, { color: selectedColor }]}>{leitnerDescription(value)}</Text>
      <Text style={[styles.rule, { color: colors.textSecondary }]}>{LEITNER_RULE}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.xs,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  pill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 2,
    borderRadius: 10,
    borderWidth: 1,
  },
  number: {
    fontFamily: Fonts.latin,
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  name: {
    fontFamily: Fonts.latin,
    fontSize: 10,
    fontWeight: '600',
  },
  description: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
    marginTop: 2,
  },
  rule: {
    fontFamily: Fonts.latin,
    fontSize: 12,
  },
});
