import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { Fonts, Radius, Type } from '@/constants/theme';

import { R } from './palette';

export type PopTone = 'perfect' | 'great' | 'good' | 'miss' | 'echo';

export interface PopData {
  id: number;
  text: string;
  tone: PopTone;
}

const TONE_COLOR: Readonly<Record<PopTone, string>> = {
  perfect: R.amberText,
  great: R.sageText,
  good: R.text,
  miss: R.vermilionText,
  echo: R.sageText,
};

const POP_MS = 600;

/** The judgement, big, over the video (`band`: in a strip of its own, for a round without a video): pops in, floats up and fades (600 ms). With Reduce Motion it just stands there for a moment. */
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
  const small = pop.tone === 'echo';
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
    <Animated.View pointerEvents="none" style={[styles.pop, small && styles.popSmall, band && styles.popBand, style]}>
      <Text maxFontSizeMultiplier={1.2} style={[small ? styles.popTextSmall : styles.popText, { color: TONE_COLOR[pop.tone] }]}>
        {pop.text}
      </Text>
    </Animated.View>
  );
}

export interface BurstData {
  id: number;
  /** Centre, in window coordinates. */
  x: number;
  y: number;
}

const DOTS = 12;
const BURST_MS = 520;

/** A small burst of amber dots where a gap was filled. */
export function Burst({ burst, onDone }: { burst: BurstData; onDone: (id: number) => void }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const run = Animated.timing(t, { toValue: 1, duration: BURST_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    run.start(({ finished }) => {
      if (finished) onDone(burst.id);
    });
    return () => run.stop();
  }, [burst.id, onDone, t]);
  return (
    <View pointerEvents="none" style={[styles.burst, { left: burst.x, top: burst.y }]}>
      {Array.from({ length: DOTS }, (_, k) => {
        const angle = (k / DOTS) * Math.PI * 2 + (k % 3) * 0.17;
        const dist = 38 + (k % 4) * 11;
        return (
          <Animated.View
            key={k}
            style={[
              styles.dot,
              {
                opacity: t.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                transform: [
                  { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * dist] }) },
                  { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * dist] }) },
                  { scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }) },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const COUNT_MS = 420;

/** The score; counts up to a new value (set at once with Reduce Motion). */
export function ScoreText({ score, reduceMotion }: { score: number; reduceMotion: boolean }) {
  const [shown, setShown] = useState(score);
  const from = useRef(score);
  useEffect(() => {
    if (reduceMotion || score <= from.current) {
      from.current = score;
      setShown(score);
      return;
    }
    const start = Date.now();
    const base = from.current;
    let frame = 0;
    const step = () => {
      const k = Math.min(1, (Date.now() - start) / COUNT_MS);
      const value = Math.round(base + (score - base) * k);
      from.current = value;
      setShown(value);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [score, reduceMotion]);
  return (
    <Text maxFontSizeMultiplier={1.2} style={styles.score} accessibilityLabel={`Score ${score}`}>
      {shown.toLocaleString('en-US')}
    </Text>
  );
}

/**
 * A number counting from `from` to `to` (the end screen's score and readable share). It follows the frame clock, not the
 * wall clock, and is set at once with Reduce Motion or when there is nothing to count. `label` is what a screen reader says.
 */
export function CountUp({
  from,
  to,
  ms,
  reduceMotion,
  suffix = '',
  style,
  label,
}: {
  from: number;
  to: number;
  ms: number;
  reduceMotion: boolean;
  suffix?: string;
  style?: TextStyle;
  label: string;
}) {
  const [shown, setShown] = useState(reduceMotion ? to : from);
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
      {(suffix ? String(shown) : shown.toLocaleString('en-US')) + suffix}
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
  popSmall: {
    top: '12%',
  },
  popBand: {
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  popText: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.xxl + 8,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  popTextSmall: {
    fontFamily: Fonts.uiBold,
    fontSize: Type.md,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  burst: {
    position: 'absolute',
    width: 0,
    height: 0,
  },
  dot: {
    position: 'absolute',
    left: -3,
    top: -3,
    width: 7,
    height: 7,
    borderRadius: Radius.pill,
    backgroundColor: R.amberFill,
  },
  count: {
    fontFamily: Fonts.uiBold,
    color: R.text,
    fontVariant: ['tabular-nums'],
  },
  score: {
    minWidth: 54,
    textAlign: 'right',
    fontFamily: Fonts.uiBold,
    fontSize: Type.xxl,
    color: R.text,
    fontVariant: ['tabular-nums'],
  },
});
