import * as Haptics from 'expo-haptics';
import { Minus, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/**
 * Each button is 40 x 36 pt (a 20 pt icon, 10 / 8 pt padding); this slop brings the touch target to 44 x 44 pt
 * without making the control any bigger.
 */
const HIT_SLOP = { top: 4, bottom: 4, left: 2, right: 2 } as const;

interface StepperProps {
  /** null while loading. */
  value: number | null;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Display form of the value, e.g. "1.2×". */
  format?: (value: number) => string;
  /** What is being changed, for VoiceOver ("new kanji per day"). */
  label: string;
}

/** Compact − value + control for small numeric settings. */
export function Stepper({ value, min, max, step = 1, onChange, format = String, label }: StepperProps) {
  const { colors } = useTheme();
  // Round to the step's precision so 0.1 steps don't accumulate float error.
  const snap = (n: number) => Math.round(n / step) * step;
  const change = (next: number) => {
    void Haptics.selectionAsync();
    onChange(Math.min(max, Math.max(min, Number(snap(next).toFixed(4)))));
  };
  const atMin = value === null || value <= min;
  const atMax = value === null || value >= max;
  return (
    <View style={[styles.stepper, { borderColor: colors.border }]}>
      <Pressable
        onPress={() => value !== null && change(value - step)}
        disabled={atMin}
        hitSlop={HIT_SLOP}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel={`Decrease ${label}`}
      >
        <Minus color={atMin ? colors.border : colors.indigo} size={IconSize.md} />
      </Pressable>
      <Text style={[styles.value, { color: colors.text }]} accessibilityLabel={`${label}: ${value ?? ''}`}>
        {value === null ? '–' : format(value)}
      </Text>
      <Pressable
        onPress={() => value !== null && change(value + step)}
        disabled={atMax}
        hitSlop={HIT_SLOP}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel={`Increase ${label}`}
      >
        <Plus color={atMax ? colors.border : colors.indigo} size={IconSize.md} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  button: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.sm,
  },
  value: {
    minWidth: 36,
    textAlign: 'center',
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
