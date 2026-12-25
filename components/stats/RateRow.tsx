import { StyleSheet, Text, View, type Animated } from 'react-native';

import { Fonts, MaxScale, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { percentOf } from '@/utils/statsAnswers';

import { RateTrack } from './RateTrack';

const LABEL_WIDTH = 120;
const VALUE_WIDTH = 44;

interface RateRowProps {
  label: string;
  /** 0-1. */
  rate: number;
  /** The amber word under the label. */
  slips: boolean;
  grow: Animated.Value;
  accessibilityLabel: string;
}

/** One group's share: its name, the bar and the percentage. */
export function RateRow({ label, rate, slips, grow, accessibilityLabel }: RateRowProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessible accessibilityLabel={accessibilityLabel}>
      <View style={styles.labelBox}>
        <Text maxFontSizeMultiplier={MaxScale.label} style={[styles.label, { color: colors.text }]}>
          {label}
        </Text>
        {slips && (
          <Text maxFontSizeMultiplier={MaxScale.label} style={[styles.slips, { color: colors.amberText }]}>
            slips
          </Text>
        )}
      </View>
      <RateTrack value={rate} grow={grow} />
      <Text maxFontSizeMultiplier={MaxScale.label} style={[styles.value, { color: colors.text }]}>
        {percentOf(rate)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 32,
  },
  labelBox: {
    width: LABEL_WIDTH,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  slips: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  value: {
    width: VALUE_WIDTH,
    textAlign: 'right',
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontVariant: ['tabular-nums'],
  },
});
