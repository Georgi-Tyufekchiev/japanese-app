import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { useReducedMotion } from '@/components/Motion';
import { Fonts, IconSize, MaxScale, PRESSED_OPACITY, Radius, Spacing, TextStyles, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';

/** How long the bar takes to grow after an item (docs/ui-standard-phone.md 9: bars 600–900). */
const BAR_MS = 600;

/**
 * The top of a practice session (docs/practice.md 4): ✕ (closes at once), the format's name centred (the next item
 * may be another kind), the count, and under them a thin bar grown by `scaleX`. The bar jumps under Reduce Motion.
 */
export function PracticeHeader({
  index,
  total,
  title,
  count,
  onClose,
}: {
  /** The item being asked, from 0. */
  index: number;
  total: number;
  /** The format's name (Readings, Flashcards…). */
  title: string;
  /** Said in place of "3 / 41" (a flashcard coming back says "Again"). */
  count?: string;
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
    <View>
      <View style={styles.row}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={({ pressed }) => [styles.side, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
        >
          <X color={colors.text} size={IconSize.lg} />
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header" maxFontSizeMultiplier={MaxScale.label}>
          {title}
        </Text>
        <View style={[styles.side, styles.end]}>
          <Text
            style={[styles.count, { color: colors.textSecondary }]}
            maxFontSizeMultiplier={MaxScale.label}
            accessibilityLabel={count ?? `${index + 1} of ${total}`}
          >
            {count ?? `${index + 1} / ${total}`}
          </Text>
        </View>
      </View>
      <View
        style={[styles.track, { backgroundColor: colors.border }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Animated.View style={[styles.fill, { backgroundColor: colors.indigo, transform: [{ scaleX: progress }] }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  // Equal sides, so the name sits in the middle.
  side: {
    minWidth: 64,
    minHeight: 44,
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontFamily: Fonts.latin,
    fontSize: Type.button,
    lineHeight: 22,
    fontWeight: '600',
  },
  end: {
    alignItems: 'flex-end',
  },
  count: {
    ...TextStyles.rowDetail,
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 3,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  fill: {
    ...StyleSheet.absoluteFill,
    transformOrigin: 'left',
  },
});
