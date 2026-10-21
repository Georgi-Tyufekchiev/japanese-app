import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { LEITNER_BOXES, LEITNER_RULE, leitnerDescription, leitnerName, type LeitnerStatus } from '@/types/kanji';

const OPTIONS: readonly LeitnerStatus[] = [null, ...LEITNER_BOXES];

interface LeitnerSelectorProps {
  value: LeitnerStatus;
  onChange: (value: LeitnerStatus) => void;
  disabled?: boolean;
}

/**
 * Segmented control: New, 1-5, with what the selected box means underneath. A manual override of
 * the writing box (not logged as a review).
 */
export function LeitnerSelector({ value, onChange, disabled = false }: LeitnerSelectorProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
    <View style={[styles.track, { borderColor: colors.border }]} accessibilityRole="radiogroup">
      {OPTIONS.map((option) => {
        const selected = option === value;
        const label = option === null ? 'New' : String(option);
        return (
          <Pressable
            key={label}
            disabled={disabled}
            onPress={() => {
              if (selected) return;
              void Haptics.selectionAsync();
              onChange(option);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            accessibilityLabel={option === null ? 'New, never practised' : `Box ${option}, ${leitnerName(option)}`}
            style={[styles.segment, selected && { backgroundColor: option === 5 ? colors.sage : colors.indigo }]}
          >
            <Text style={[styles.label, { color: selected ? '#FFFFFF' : colors.text }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
      <Text style={[styles.description, { color: colors.text }]}>{leitnerDescription(value)}</Text>
      <Text style={[styles.rule, { color: colors.textSecondary }]}>{LEITNER_RULE}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.xs,
  },
  track: {
    flexDirection: 'row',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    overflow: 'hidden',
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  description: {
    fontFamily: Fonts.latin,
    fontSize: 14,
    marginTop: 2,
  },
  rule: {
    fontFamily: Fonts.latin,
    fontSize: 12,
  },
});
