import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { InfoButton } from '@/components/InfoButton';
import { Fonts, leitnerColor, leitnerTextColor, MaxScale, Radius, Spacing, Type, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { LEITNER_BOXES, LEITNER_RULE, leitnerDescription, leitnerName, type LeitnerStatus } from '@/types/kanji';

const OPTIONS: readonly LeitnerStatus[] = [null, ...LEITNER_BOXES];

interface LeitnerSelectorProps {
  value: LeitnerStatus;
  onChange: (value: LeitnerStatus) => void;
  disabled?: boolean;
}

/**
 * New, then the five writing statuses (Starting to Mastered) as coloured pills (the same colours as the Kanji tab's
 * staircase), with what the selected one means underneath. A manual override of the writing status (not logged as
 * a review). Unselected pills and the description use the status's text shade; a selected pill is a solid fill.
 */
export function LeitnerSelector({ value, onChange, disabled = false }: LeitnerSelectorProps) {
  const { colors, isDark } = useTheme();
  const selectedText = leitnerTextColor(value, isDark);
  return (
    <View style={styles.container}>
      <View style={styles.row} accessibilityRole="radiogroup">
        {OPTIONS.map((option) => {
          const selected = option === value;
          const color = leitnerColor(option, isDark);
          const textColor = selected ? colors.onMidtone : leitnerTextColor(option, isDark);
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
                styles.pill,
                {
                  backgroundColor: selected ? color : withAlpha(color, 0.12),
                  borderColor: selected ? color : withAlpha(color, 0.35),
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                },
              ]}
            >
              <Text style={[styles.number, { color: textColor }]} maxFontSizeMultiplier={MaxScale.label}>
                {option === null ? '–' : option}
              </Text>
              <Text
                style={[styles.name, { color: textColor }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                maxFontSizeMultiplier={MaxScale.label}
              >
                {leitnerName(option)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.descriptionRow}>
        <Text style={[styles.description, { color: selectedText }]}>{leitnerDescription(value)}</Text>
        <InfoButton title="Writing boxes" text={LEITNER_RULE} />
      </View>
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
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  number: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  name: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  description: {
    flex: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
    marginTop: 2,
  },
  descriptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
});
