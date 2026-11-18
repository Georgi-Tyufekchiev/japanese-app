import { StyleSheet, Text, View } from 'react-native';

import { Fonts, leitnerColor, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { LEITNER_RANGE, leitnerName, type LeitnerStatus } from '@/types/kanji';

export function leitnerLabel(status: LeitnerStatus): string {
  return status === null ? 'New' : `${leitnerName(status)}, likely remembered for ${LEITNER_RANGE[status]}`;
}

/**
 * Compact writing-progress badge: "New", or the Leitner box number in its status colour (warm while
 * learning, green when strong); Mastered (box 5) is filled.
 */
export function LeitnerBadge({ status }: { status: LeitnerStatus }) {
  const { colors, isDark } = useTheme();
  const color = leitnerColor(status, isDark);
  const mastered = status === 5;
  return (
    <View
      style={[styles.badge, { borderColor: color, backgroundColor: mastered ? color : withAlpha(color, 0.14) }]}
      accessibilityLabel={leitnerLabel(status)}
    >
      <Text style={[styles.label, { color: mastered ? colors.onAccent : color }]}>{status === null ? 'New' : status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    minWidth: 20,
    paddingHorizontal: 5,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
