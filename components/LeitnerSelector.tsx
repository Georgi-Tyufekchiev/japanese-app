import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { InfoButton } from '@/components/InfoButton';
import { leitnerColor, leitnerTextColor, PRESSED_OPACITY, Radius, Spacing, TextStyles } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { LEITNER_BOXES, LEITNER_RULE, leitnerDescription, leitnerName, type LeitnerStatus } from '@/types/kanji';

const OPTIONS: readonly LeitnerStatus[] = [null, ...LEITNER_BOXES];

interface LeitnerSelectorProps {
  value: LeitnerStatus;
  onChange: (value: LeitnerStatus) => void;
  disabled?: boolean;
}

/**
 * New, then the five writing statuses (Starting to Mastered) as answer choices, three to a row, each with its status
 * colour as a dot (the Kanji tab's staircase colours), and what the selected one means underneath. A manual override of
 * the writing status (not logged as a review).
 */
export function LeitnerSelector({ value, onChange, disabled = false }: LeitnerSelectorProps) {
  const { colors, isDark } = useTheme();
  // Large text: two to a row, so no name breaks inside itself.
  const largeText = useWindowDimensions().fontScale > 1.3;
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
              accessibilityLabel={option === null ? 'New' : leitnerDescription(option)}
              style={({ pressed }) => [
                styles.choice,
                largeText && styles.half,
                selected
                  ? { backgroundColor: colors.surface, borderColor: color, borderWidth: 2 }
                  : { borderColor: colors.border },
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.dot, { backgroundColor: color }]} />
              <Text style={[styles.name, { color: colors.text }, selected && styles.selectedName]}>{leitnerName(option)}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.descriptionRow}>
        <Text style={[styles.description, { color: leitnerTextColor(value, isDark) }]}>{leitnerDescription(value)}</Text>
        <InfoButton title="Writing boxes" text={LEITNER_RULE} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  choice: {
    flexGrow: 1,
    flexBasis: '30%',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  half: {
    flexBasis: '45%',
  },
  pressed: {
    opacity: PRESSED_OPACITY,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  name: {
    ...TextStyles.rowDetail,
    flexShrink: 1,
  },
  selectedName: {
    fontWeight: '600',
  },
  descriptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  description: {
    flex: 1,
    ...TextStyles.rowDetail,
  },
});
