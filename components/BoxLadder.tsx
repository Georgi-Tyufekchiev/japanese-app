import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { useReducedMotion } from '@/components/Motion';
import {
  Fonts,
  leitnerColor,
  leitnerTextColor,
  PRESSED_OPACITY,
  Radius,
  Spacing,
  Type,
  withAlpha,
} from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { LEITNER_RANGE, LEITNER_RANGE_SHORT, leitnerName, type LeitnerBox } from '@/types/kanji';

/** The tallest bar (the fullest box), in points. */
const MAX_BAR_HEIGHT = 120;
/** A box with any kanji in it never draws shorter than this, so one kanji still shows as a bar. */
const MIN_BAR_HEIGHT = 8;
/** An empty box: a thin tinted line on the baseline, so the column still reads (and taps) as a box. */
const EMPTY_BAR_HEIGHT = 2;

interface BoxLadderProps {
  byBox: { box: LeitnerBox; count: number }[];
  onPressBox: (box: LeitnerBox) => void;
}

/**
 * Writing progress from Starting to Mastered: one bar per box, its height the number of kanji in it (the fullest box is
 * the tallest). Tap a bar to browse those kanji.
 */
export function BoxLadder({ byBox, onPressBox }: BoxLadderProps) {
  const max = Math.max(1, ...byBox.map((b) => b.count));
  return (
    <View style={styles.bars}>
      {byBox.map((item, index) => (
        <Bar
          key={item.box}
          box={item.box}
          count={item.count}
          height={item.count === 0 ? EMPTY_BAR_HEIGHT : Math.max(MIN_BAR_HEIGHT, (item.count / max) * MAX_BAR_HEIGHT)}
          delay={index * 90}
          onPress={() => onPressBox(item.box)}
        />
      ))}
    </View>
  );
}

function Bar({
  box,
  count,
  height,
  delay,
  onPress,
}: {
  box: LeitnerBox;
  count: number;
  height: number;
  delay: number;
  onPress: () => void;
}) {
  const { colors, isDark } = useTheme();
  const reduced = useReducedMotion();
  const color = leitnerColor(box, isDark);
  const textColor = leitnerTextColor(box, isDark);
  const [grow] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.timing(grow, {
      toValue: 1,
      duration: reduced ? 0 : 650,
      delay: reduced ? 0 : delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [grow, delay, reduced]);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${leitnerName(box)}: ${count} kanji, likely remembered for ${LEITNER_RANGE[box]}. Browse them`}
      style={({ pressed }) => [styles.slot, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Text style={[styles.count, { color: count > 0 ? colors.text : colors.textSecondary }]}>{count}</Text>
      <Animated.View
        style={[
          styles.bar,
          {
            height,
            backgroundColor: count > 0 ? color : withAlpha(color, 0.3),
            transform: [{ scaleY: grow }],
          },
        ]}
      />
      <Text style={[styles.name, { color: textColor }]} numberOfLines={1} adjustsFontSizeToFit>
        {leitnerName(box)}
      </Text>
      <Text style={[styles.interval, { color: colors.textSecondary }]}>{LEITNER_RANGE_SHORT[box]}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  slot: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  count: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  bar: {
    width: '100%',
    borderRadius: Radius.sm,
    transformOrigin: 'bottom',
  },
  name: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
  },
  interval: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontVariant: ['tabular-nums'],
  },
});
