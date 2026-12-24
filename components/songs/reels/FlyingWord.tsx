import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';

import { Fonts, Type } from '@/constants/theme';

import { R, TEXT_SHADOW } from './palette';

export interface Flight {
  id: number;
  text: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
}

/** A small copy of a saved word that flies to the Words button; `onDone` when it lands (the badge counts it then). */
export function FlyingWord({ flight, onDone }: { flight: Flight; onDone: (id: number) => void }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const animation = Animated.timing(t, { toValue: 1, duration: 620, easing: Easing.bezier(0.45, 0, 0.7, 0.6), useNativeDriver: true });
    animation.start(({ finished }) => {
      if (finished) onDone(flight.id);
    });
    // The word lands even when the animation does not finish (the screen is leaving, or the driver stalls).
    const fallback = setTimeout(() => onDone(flight.id), 900);
    return () => {
      animation.stop();
      clearTimeout(fallback);
    };
  }, [flight.id, onDone, t]);
  const dx = flight.to.x - flight.from.x;
  const dy = flight.to.y - flight.from.y;
  const translateX = t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, dx * 0.35, dx] });
  const translateY = t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, dy * 0.35 - 28, dy] });
  const scale = t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [1, 1.15, 0.3] });
  const opacity = t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0.25] });
  return (
    <Animated.Text
      pointerEvents="none"
      style={[styles.word, { left: flight.from.x, top: flight.from.y, opacity, transform: [{ translateX }, { translateY }, { scale }] }]}
    >
      {flight.text}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  word: {
    position: 'absolute',
    marginLeft: -24,
    marginTop: -18,
    fontFamily: Fonts.kanjiBold,
    fontSize: Type.xxl,
    color: R.sageText,
    ...TEXT_SHADOW,
  },
});
