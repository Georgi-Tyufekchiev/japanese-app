import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, type TextStyle } from 'react-native';

import { Fonts, Radius, Spacing, Type } from '@/constants/theme';

import { R, Scrim } from './palette';

export interface PopData {
  id: number;
}

const POP_MS = 600;

/** Miss, big, over the video (`band`: in a strip of its own, for a round without a video): pops in, floats up and fades (600 ms). With Reduce Motion it just stands there for a moment. */
export function Pop({ pop, reduceMotion, onDone, band = false }: { pop: PopData; reduceMotion: boolean; onDone: (id: number) => void; band?: boolean }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion) {
      const timer = setTimeout(() => onDone(pop.id), 700);
      return () => clearTimeout(timer);
    }
    const run = Animated.timing(t, { toValue: 1, duration: POP_MS, easing: Easing.out(Easing.quad), useNativeDriver: true });
    run.start(({ finished }) => {
      if (finished) onDone(pop.id);
    });
    return () => run.stop();
  }, [pop.id, reduceMotion, onDone, t]);
  const style = reduceMotion
    ? undefined
    : {
        opacity: t.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0] }),
        transform: [
          { translateY: t.interpolate({ inputRange: [0.5, 1], outputRange: [0, -36], extrapolate: 'clamp' }) },
          { scale: t.interpolate({ inputRange: [0, 0.22, 0.5], outputRange: [0.4, 1.22, 1], extrapolate: 'clamp' }) },
        ],
      };
  return (
    <Animated.View pointerEvents="none" style={[styles.pop, band && styles.popBand, style]}>
      <Text maxFontSizeMultiplier={1.2} style={styles.popText}>
        Miss
      </Text>
    </Animated.View>
  );
}

/**
 * A percentage counting from `from` to `to` (the end screen's readable share). It follows the frame clock, not the wall
 * clock, and is set at once with Reduce Motion or when there is nothing to count. `label` is what a screen reader says.
 */
export function CountUp({ from, to, ms, reduceMotion, style, label }: { from: number; to: number; ms: number; reduceMotion: boolean; style?: TextStyle; label: string }) {  const [shown, setShown] = useState(reduceMotion ? to : from);
  const at = useRef(reduceMotion ? to : from);
  useEffect(() => {
    if (reduceMotion || to === at.current) {
      at.current = to;
      setShown(to);
      return;
    }
    const base = at.current;
    let t0: number | null = null;
    let frame = 0;
    const step = (now: number) => {
      if (t0 === null) t0 = now;
      const k = Math.min(1, (now - t0) / ms);
      const value = Math.round(base + (to - base) * k);
      at.current = value;
      setShown(value);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [to, ms, reduceMotion]);
  return (
    <Text maxFontSizeMultiplier={1.2} style={[styles.count, style]} accessibilityLabel={label}>
      {`${shown}%`}
    </Text>
  );
}

const styles = StyleSheet.create({
  pop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '22%',
    alignItems: 'center',
  },
  popBand: {
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  popText: {
    // its own backing: a bright clip may be under it
    overflow: 'hidden',
    paddingHorizontal: Spacing.ms,
    borderRadius: Radius.md,
    backgroundColor: Scrim.glass,
    fontFamily: Fonts.uiBold,
    fontSize: Type.xxl + 8,
    color: R.vermilionText,
  },
  count: {
    fontFamily: Fonts.uiBold,
    color: R.text,
    fontVariant: ['tabular-nums'],
  },
});
