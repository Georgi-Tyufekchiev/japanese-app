import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { useReducedMotion } from '@/components/Motion';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** How long the bar takes to grow after an item (docs/ui-standard-phone.md 9: bars 600–900). */
const BAR_MS = 600;

/**
 * The top of a practice session (docs/practice.md 4): ✕ (closes at once), a thin bar grown by `scaleX`, the count,
 * and under them the format's name, since the next item may be another kind. The bar jumps under Reduce Motion.
 */
export function PracticeHeader({
  index,
  total,
  title,
  onClose,
}: {
  /** The item being asked, from 0. */
  index: number;
  total: number;
  /** The format's name (Readings, Flashcards…). */
  title: string;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const done = total > 0 ? index / total : 0;
  const [progress] = useState(() => new Animated.Value(done));

  useEffect(() => {
    if (reduced) {
      progress.setValue(done);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: done,
      duration: BAR_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [done, progress, reduced]);

  return (
    <View style={styles.header}>
      <View style={styles.row}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={({ pressed }) => [styles.close, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <X color={colors.textSecondary} size={IconSize.lg} />
        </Pressable>
        <View
          style={[styles.track, { backgroundColor: colors.border }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Animated.View
            style={[styles.fill, { backgroundColor: colors.amber, transform: [{ scaleX: progress }] }]}
          />
        </View>
        <Text
          style={[styles.count, { color: colors.textSecondary }]}
          maxFontSizeMultiplier={MaxScale.label}
          accessibilityLabel={`${index + 1} of ${total}`}
        >
          {index + 1} / {total}
        </Text>
      </View>
      <Text style={[styles.title, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  close: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
  },
  track: {
    flex: 1,
    height: 2,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  fill: {
    ...StyleSheet.absoluteFill,
    transformOrigin: 'left',
  },
  count: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  title: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    lineHeight: 18,
  },
});
