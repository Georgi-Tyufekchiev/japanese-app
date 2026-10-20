import { StyleSheet, Text, View } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { LeitnerStatus } from '@/types/kanji';

export function leitnerLabel(status: LeitnerStatus): string {
  return status === null ? 'New' : `Box ${status}`;
}

/** Compact writing-progress badge: "New", or the Leitner box number (box 5 = mastered, in sage). */
export function LeitnerBadge({ status }: { status: LeitnerStatus }) {
  const { colors } = useTheme();
  const color = status === null ? colors.textSecondary : status === 5 ? colors.sage : colors.indigo;
  return (
    <View style={[styles.badge, { borderColor: color }]} accessibilityLabel={leitnerLabel(status)}>
      <Text style={[styles.label, { color }]}>{status === null ? 'New' : status}</Text>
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
