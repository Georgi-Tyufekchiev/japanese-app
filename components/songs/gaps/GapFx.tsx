import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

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

/** The judgement, big, over the stage: pops in, floats up and fades (600 ms). With Reduce Motion it just stands there for a moment. */
export function Pop({ pop, reduceMotion, onDone }: { pop: PopData; reduceMotion: boolean; onDone: (id: number) => void }) {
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
    <Animated.View pointerEvents="none" style={[styles.pop, small && styles.popSmall, style]}>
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
  score: {
    minWidth: 54,
    textAlign: 'right',
    fontFamily: Fonts.uiBold,
    fontSize: Type.xxl,
    color: R.text,
    fontVariant: ['tabular-nums'],
  },
});
