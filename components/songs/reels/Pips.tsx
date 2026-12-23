import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { Fonts, IconSize, Spacing, Type } from '@/constants/theme';
import { MEETS_MAX } from '@/utils/reelsFeed';

import { R } from './palette';

interface PipsProps {
  count: number;
  /** Its last question was answered right at the first try: said beside the pips, which only count meetings. */
  recognised?: boolean;
  /** The three pips just filled: they pulse sage once (not under Reduce Motion). */
  pulse?: boolean;
  reduceMotion?: boolean;
  /** Centred in its row (under a quiz line); else at the start. */
  center?: boolean;
  /** Sits in a row beside something else (no space above). */
  inline?: boolean;
}

/**
 * "Met" and the three pips of a saved word: one more is filled each time its line plays to the end again or a quiz on it is
 * answered right. Hearing a word is not knowing it, so "Recognised" stands apart (docs/songs.md 13.10).
 */
export function Pips({ count, recognised = false, pulse = false, reduceMotion = false, center = false, inline = false }: PipsProps) {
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
    <View
      style={[styles.wrap, center && styles.centered, inline && styles.inlined]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`Met ${n} of ${MEETS_MAX} times${recognised ? ', recognised' : ''}`}
    >
      <Text style={styles.label} maxFontSizeMultiplier={1.2}>
        Met
      </Text>
      <Animated.View
        style={[styles.row, { transform: [{ scale }] }, pulse && !reduceMotion && styles.glow]}>
        {Array.from({ length: MEETS_MAX }, (_, i) => (
          <View key={i} style={[styles.pip, i < n && styles.on]} />
        ))}
      </Animated.View>
      {recognised ? (
        <View style={styles.recognised}>
          <Check size={IconSize.sm} color={R.sageText} strokeWidth={2} />
          <Text style={[styles.label, styles.known]} maxFontSizeMultiplier={1.2}>
            Recognised
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  label: {
    fontFamily: Fonts.ui,
    fontSize: Type.xs,
    color: R.textSecondary,
  },
  known: {
    color: R.sageText,
  },
  recognised: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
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
