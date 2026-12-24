import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { useReducedMotion } from '@/components/Motion';
import { Fonts, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

export interface DistributionItem {
  key: string;
  label: string;
  count: number;
  /** Bar colour for this category (e.g. its JLPT level); indigo by default. */
  color?: string;
}

/**
 * Horizontal bars that grow in when shown: flat indigo (a quantity) unless an item has its own colour, labels and
 * values in text colours, a recessive track so empty categories still read as zero.
 */
export function DistributionBars({ items, labelWidth = 56 }: { items: DistributionItem[]; labelWidth?: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const max = Math.max(1, ...items.map((item) => item.count));
  const [grow] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const animation = Animated.timing(grow, {
      toValue: 1,
      duration: reduced ? 0 : 700,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [grow, reduced]);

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
            <Animated.View
              style={[
                styles.bar,
                {
                  backgroundColor: item.color ?? colors.indigo,
                  width: `${(item.count / max) * 100}%`,
                  transform: [{ scaleX: grow }],
                },
              ]}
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
    fontSize: Type.sm,
  },
  track: {
    flex: 1,
    height: 8,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    transformOrigin: 'left',
  },
  value: {
    width: 52,
    textAlign: 'right',
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontVariant: ['tabular-nums'],
  },
});
