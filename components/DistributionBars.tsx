import { StyleSheet, Text, View } from 'react-native';

import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

export interface DistributionItem {
  key: string;
  label: string;
  count: number;
}

/**
 * Single-series horizontal bars: one hue for magnitude, labels and values in text colors,
 * a recessive track so empty categories still read as zero.
 */
export function DistributionBars({ items, labelWidth = 56 }: { items: DistributionItem[]; labelWidth?: number }) {
  const { colors } = useTheme();
  const max = Math.max(1, ...items.map((item) => item.count));

  return (
    <View style={styles.list} accessibilityRole="list">
      {items.map((item) => (
        <View
          key={item.key}
          style={styles.row}
          accessible
          accessibilityLabel={`${item.label}: ${item.count}`}
        >
          <Text style={[styles.label, { width: labelWidth, color: colors.textSecondary }]}>{item.label}</Text>
          <View style={[styles.track, { backgroundColor: colors.border }]}>
            <View
              style={[styles.bar, { backgroundColor: colors.indigo, width: `${(item.count / max) * 100}%` }]}
            />
          </View>
          <Text style={[styles.value, { color: colors.text }]}>{item.count.toLocaleString()}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  label: {
    fontFamily: Fonts.latin,
    fontSize: 14,
  },
  track: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: 4,
  },
  value: {
    width: 52,
    textAlign: 'right',
    fontFamily: Fonts.latin,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
});
