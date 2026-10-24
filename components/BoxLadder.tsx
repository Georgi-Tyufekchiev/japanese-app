import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { useReducedMotion } from '@/components/Motion';
import { Fonts, leitnerColor, Radius, Spacing, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { LEITNER_INTERVAL_DAYS, leitnerName, type LeitnerBox } from '@/types/kanji';

/** Step heights rise from Box 1 to Box 5, like stairs; the tallest is this many points. */
const MAX_STEP_HEIGHT = 120;
const STEP_HEIGHTS = [0.42, 0.56, 0.7, 0.85, 1];

function intervalLabel(box: LeitnerBox): string {
  const days = LEITNER_INTERVAL_DAYS[box];
  if (days === 1) return 'daily';
  if (days === 7) return 'weekly';
  if (days === 30) return 'monthly';
  return `${days} days`;
}

interface BoxLadderProps {
  byBox: { box: LeitnerBox; count: number }[];
  /** Kanji never practised. */
  newCount: number;
  onPressBox: (box: LeitnerBox) => void;
}

/**
 * Writing progress as a staircase: kanji climb from Box 1 (Learning) to Box 5 (Mastered). Each step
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
      accessibilityLabel={`Box ${box}, ${leitnerName(box)}: ${count} kanji, reviewed ${intervalLabel(box)}. Browse them`}
      style={({ pressed }) => [styles.stepSlot, { opacity: pressed ? 0.6 : 1 }]}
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
        <Text style={[styles.boxNumber, { color: fill > 0.35 ? '#FFFFFF' : color }]}>{box}</Text>
      </Animated.View>
      <Text style={[styles.name, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {leitnerName(box)}
      </Text>
      <Text style={[styles.interval, { color: colors.textSecondary }]}>{intervalLabel(box)}</Text>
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
    fontSize: 14,
  },
  summaryValue: {
    fontSize: 20,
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
    fontSize: 12,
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
    fontSize: 16,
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
    fontSize: 15,
    fontWeight: '800',
    marginBottom: Spacing.xs + 2,
  },
  name: {
    fontFamily: Fonts.latin,
    fontSize: 11,
    fontWeight: '700',
  },
  interval: {
    fontFamily: Fonts.latin,
    fontSize: 10,
  },
});
