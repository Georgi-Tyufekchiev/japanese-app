import * as Haptics from 'expo-haptics';
import { Flame } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { useReducedMotion } from '@/components/Motion';
import { Fonts, IconSize, Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { feedbackPhrase, type Phrase } from '@/utils/encouragement';

/** One graded answer to celebrate; a new `id` replays the animation. */
export interface Burst {
  id: number;
  passed: boolean;
  phrase: Phrase;
}

/** Builds the next burst: the phrase varies with the number of answers so far. */
export function nextBurst(previous: Burst | null, passed: boolean, answered: number): Burst {
  return { id: (previous?.id ?? 0) + 1, passed, phrase: feedbackPhrase(passed, answered) };
}

/**
 * A short phrase that pops up over the screen after an answer (いいね！ / ドンマイ) and floats away.
 * Never blocks touches, so auto-advance and the next tap carry on underneath.
 */
export function FeedbackBurst({ burst }: { burst: Burst | null }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!burst) return;
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: reduced ? 500 : 650,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [burst, progress, reduced]);

  if (!burst) return null;
  const color = burst.passed ? colors.sage : colors.vermilion;
  // The small text takes the text shade; the border keeps the accent.
  const textColor = burst.passed ? colors.sageText : colors.vermilionText;
  // It follows every answer, so it only fades and drifts up a little: no scale pop.
  const opacity = progress.interpolate({ inputRange: [0, 0.15, 0.65, 1], outputRange: [0, 1, 1, 0] });
  const translateY = reduced ? 0 : progress.interpolate({ inputRange: [0, 1], outputRange: [6, -14] });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.burstLayer, { opacity, transform: [{ translateY }] }]}
      accessibilityLiveRegion="polite"
      accessibilityLabel={burst.phrase.en}
    >
      <View
        style={[
          styles.burst,
          { backgroundColor: burst.passed ? colors.sageSoft : colors.vermilionSoft, borderColor: color },
        ]}
      >
        <Text style={[styles.burstJa, { color: textColor }]}>{burst.phrase.ja}</Text>
        <Text style={[styles.burstEn, { color: textColor }]}>{burst.phrase.en}</Text>
      </View>
    </Animated.View>
  );
}

/** "🔥 5 in a row" once three or more answers in a row were right; it changes on every answer, so it stays still. */
export function ComboBadge({ count }: { count: number }) {
  const { colors } = useTheme();
  if (count < 3) return null;
  return (
    <View style={[styles.combo, { backgroundColor: colors.amberSoft }]} accessible accessibilityLabel={`${count} in a row`}>
      <Flame color={colors.amber} size={IconSize.sm} />
      <Text style={[styles.comboText, { color: colors.amberText }]}>{count} in a row</Text>
    </View>
  );
}

/**
 * A Japanese teacher's red hanko stamp for a finished session, thumped on with a haptic tap:
 * よくできました ("well done") or がんばりました ("good effort").
 */
export function Stamp({ phrase }: { phrase: Phrase }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.sequence([
      Animated.delay(reduced ? 0 : 250),
      Animated.timing(progress, {
        toValue: 1,
        duration: reduced ? 0 : 260,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    animation.start(({ finished }) => {
      if (finished) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    });
    return () => animation.stop();
  }, [progress, reduced]);

  const half = Math.ceil(phrase.ja.length / 2);
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [2.4, 1] });
  return (
    <View style={styles.stampWrap} accessible accessibilityLabel={`Stamp: ${phrase.en}`}>
      <Animated.View
        style={[
          styles.stamp,
          { borderColor: colors.vermilion, opacity: progress, transform: [{ scale }, { rotate: '-12deg' }] },
        ]}
      >
        <View style={[styles.stampInner, { borderColor: colors.vermilion }]}>
          <Text style={[styles.stampText, { color: colors.vermilionText }]}>{phrase.ja.slice(0, half)}</Text>
          <Text style={[styles.stampText, { color: colors.vermilionText }]}>{phrase.ja.slice(half)}</Text>
        </View>
      </Animated.View>
      <Text style={[styles.stampEn, { color: colors.textSecondary }]}>{phrase.en}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  burstLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  burst: {
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
    borderRadius: 20,
    borderWidth: 2,
  },
  burstJa: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xxl,
  },
  burstEn: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
  },
  combo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  comboText: {
    fontFamily: Fonts.latin,
    fontSize: Type.xs,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  stampWrap: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  stamp: {
    width: 116,
    height: 116,
    borderRadius: 58,
    borderWidth: 4,
    padding: 5,
  },
  stampInner: {
    flex: 1,
    borderRadius: 60,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampText: {
    fontFamily: Fonts.kanjiBold,
    fontSize: Type.lg,
    lineHeight: 26,
  },
  stampEn: {
    fontFamily: Fonts.latin,
    fontSize: Type.sm,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
});
