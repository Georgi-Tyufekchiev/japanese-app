import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useReducedMotion } from '@/components/Motion';
import {
  Fonts,
  jlptColor,
  jlptTextColor,
  MaxScale,
  PRESSED_OPACITY,
  Spacing,
  Type,
  withAlpha,
} from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { JlptLevel } from '@/types/kanji';

const SIZE = 58;
const STROKE = 6;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface JlptProgress {
  level: JlptLevel;
  count: number;
  started: number;
}

/** N5 -> N1 progress rings: the share of each level's kanji you have started. Tap one to browse it. */
export function JlptRings({ levels, onPress }: { levels: JlptProgress[]; onPress: (level: JlptLevel) => void }) {
  return (
    <View style={styles.row}>
      {levels.map((item, index) => (
        <Ring key={item.level} item={item} delay={index * 90} onPress={() => onPress(item.level)} />
      ))}
    </View>
  );
}

function Ring({ item, delay, onPress }: { item: JlptProgress; delay: number; onPress: () => void }) {
  const { colors, isDark } = useTheme();
  const reduced = useReducedMotion();
  const color = jlptColor(item.level, isDark);
  const ratio = item.count === 0 ? 0 : item.started / item.count;
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.timing(progress, {
      // A sliver of colour as soon as one kanji is started, so early progress is visible.
      toValue: item.started > 0 ? Math.max(ratio, 0.03) : 0,
      duration: reduced ? 0 : 900,
      delay: reduced ? 0 : delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false, // SVG props can't use the native driver
    });
    animation.start();
    return () => animation.stop();
  }, [progress, ratio, item.started, delay, reduced]);

  const dashOffset = progress.interpolate({ inputRange: [0, 1], outputRange: [CIRCUMFERENCE, 0] });
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`N${item.level}: ${item.started} of ${item.count} kanji started. Browse N${item.level}`}
      style={({ pressed }) => [styles.ring, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <View>
        <Svg width={SIZE} height={SIZE} style={styles.svg}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} stroke={withAlpha(color, 0.18)} strokeWidth={STROKE} fill="none" />
          <AnimatedCircle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            stroke={color}
            strokeWidth={STROKE}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
            strokeDashoffset={dashOffset}
          />
        </Svg>
        <View style={styles.center}>
          <Text style={[styles.started, { color: colors.text }]} maxFontSizeMultiplier={MaxScale.label}>{item.started}</Text>
        </View>
      </View>
      <Text style={[styles.level, { color: jlptTextColor(item.level, isDark) }]} maxFontSizeMultiplier={MaxScale.label}>N{item.level}</Text>
      <Text style={[styles.total, { color: colors.textSecondary }]} maxFontSizeMultiplier={MaxScale.label}>of {item.count.toLocaleString()}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  ring: {
    alignItems: 'center',
    gap: 2,
  },
  svg: {
    transform: [{ rotate: '-90deg' }], // start the arc at 12 o'clock
  },
  center: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  started: {
    fontFamily: Fonts.latin,
    fontSize: Type.md,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  level: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '700',
    marginTop: Spacing.xs,
  },
  total: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontVariant: ['tabular-nums'],
  },
});
