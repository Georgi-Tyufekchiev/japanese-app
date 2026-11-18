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

/** Step heights rise from the first box to the fifth, like stairs; the tallest is this many points. */
const MAX_STEP_HEIGHT = 120;
const STEP_HEIGHTS = [0.42, 0.56, 0.7, 0.85, 1];

interface BoxLadderProps {
  byBox: { box: LeitnerBox; count: number }[];
  /** Kanji never practised. */
  newCount: number;
  onPressBox: (box: LeitnerBox) => void;
}

/**
 * Writing progress as a staircase: kanji climb from Starting to Mastered. Each step
 * fills with the share of started kanji in it; tap a step to browse those kanji.
 */
export function BoxLadder({ byBox, newCount, onPressBox }: BoxLadderProps) {
  const { colors, isDark } = useTheme();
  const max = Math.max(1, ...byBox.map((b) => b.count));
  const started = byBox.reduce((sum, b) => sum + b.count, 0);

  return (
    <View style={styles.container}>
      <View style={styles.summary}>
        <Text style={[styles.summaryText, { color: colors.text }]}>
          <Text style={styles.summaryValue}>{started.toLocaleString()}</Text> kanji on the stairs
        </Text>
        <View style={[styles.newPill, { backgroundColor: withAlpha(leitnerColor(null, isDark), 0.18) }]}>
          <Text style={[styles.newPillText, { color: colors.textSecondary }]}>
            {newCount.toLocaleString()} not started
          </Text>
        </View>
      </View>

      <View style={styles.stairs}>
        {byBox.map((item, index) => (
          <Step
            key={item.box}
            box={item.box}
            count={item.count}
            fill={item.count === 0 ? 0 : Math.max(item.count / max, 0.08)}
            delay={index * 90}
            onPress={() => onPressBox(item.box)}
          />
        ))}
      </View>
    </View>
  );
}

function Step({
  box,
  count,
  fill,
  delay,
  onPress,
}: {
  box: LeitnerBox;
  count: number;
  fill: number;
  delay: number;
  onPress: () => void;
}) {
  const { colors, isDark } = useTheme();
  const reduced = useReducedMotion();
  const color = leitnerColor(box, isDark);
  const textColor = leitnerTextColor(box, isDark);
  const height = MAX_STEP_HEIGHT * STEP_HEIGHTS[box - 1];
  const [grow] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.timing(grow, {
      toValue: 1,
      duration: reduced ? 0 : 650,
      delay: reduced ? 0 : delay,
      easing: Easing.out(Easing.back(1.2)),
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
      style={({ pressed }) => [styles.stepSlot, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Text style={[styles.count, { color: count > 0 ? colors.text : colors.textSecondary }]}>{count}</Text>
      <Animated.View
        style={[
          styles.step,
          {
            height,
            backgroundColor: withAlpha(color, 0.16),
            borderColor: withAlpha(color, 0.45),
            transform: [{ scaleY: grow }],
          },
        ]}
      >
        <View style={[styles.fill, { height: `${fill * 100}%`, backgroundColor: color }]} />
        <Text style={[styles.boxNumber, { color: fill > 0.35 ? colors.onSolid : textColor }]}>{box}</Text>
      </Animated.View>
      <Text style={[styles.name, { color: textColor }]} numberOfLines={1} adjustsFontSizeToFit>
        {leitnerName(box)}
      </Text>
      <Text style={[styles.interval, { color: colors.textSecondary }]}>{LEITNER_RANGE_SHORT[box]}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.md,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  summaryText: {
    flexShrink: 1,
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
  },
  summaryValue: {
    fontSize: Type.lg,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  newPill: {
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
  },
  newPillText: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  stairs: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.xs + 2,
  },
  stepSlot: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  count: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  step: {
    width: '100%',
    borderRadius: Radius.md,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    alignItems: 'center',
    transformOrigin: 'bottom',
  },
  fill: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  boxNumber: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '800',
    marginBottom: Spacing.xs + 2,
  },
  name: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '700',
  },
  interval: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
  },
});
