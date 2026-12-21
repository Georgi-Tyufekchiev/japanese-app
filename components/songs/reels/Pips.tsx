import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { MEETS_MAX } from '@/utils/reelsFeed';

import { R } from './palette';

interface PipsProps {
  count: number;
  /** The three pips just filled: they pulse sage once (not under Reduce Motion). */
  pulse?: boolean;
  reduceMotion?: boolean;
  /** Centred in its row (under a quiz line); else at the start. */
  center?: boolean;
  /** Sits in a row beside something else (no space above). */
  inline?: boolean;
}

/** The three pips of a saved word: one more is filled each time its line plays to the end again or a quiz on it is answered. */
export function Pips({ count, pulse = false, reduceMotion = false, center = false, inline = false }: PipsProps) {
  const n = Math.max(0, Math.min(MEETS_MAX, count));
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!pulse || reduceMotion) return;
    scale.setValue(1);
    const animation = Animated.sequence([
      Animated.timing(scale, { toValue: 1.4, duration: 280, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [pulse, reduceMotion, scale]);
  return (
    <View style={[styles.wrap, center && styles.centered, inline && styles.inlined]}>
      <Animated.View
        style={[styles.row, { transform: [{ scale }] }, pulse && !reduceMotion && styles.glow]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${n} of ${MEETS_MAX} meetings`}
      >
        {Array.from({ length: MEETS_MAX }, (_, i) => (
          <View key={i} style={[styles.pip, i < n && styles.on]} />
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    marginTop: 8,
  },
  centered: {
    justifyContent: 'center',
  },
  inlined: {
    marginTop: 0,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  glow: {
    shadowColor: R.sageText,
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  pip: {
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.6)',
  },
  on: {
    backgroundColor: R.sageText,
    borderColor: R.sageText,
  },
});
