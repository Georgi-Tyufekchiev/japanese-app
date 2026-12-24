import { useEffect, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { PRESSED_OPACITY } from '@/constants/theme';

/** Whether the learner asked iOS to reduce motion; animations then jump to their end state. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active) setReduced(value);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

interface FadeInProps {
  /** Milliseconds before starting, to stagger a column of cards. */
  delay?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Fades and lifts its children in once when mounted. */
export function FadeIn({ delay = 0, children, style }: FadeInProps) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: reduced ? 0 : 420,
      delay: reduced ? 0 : delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, delay, reduced]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/**
 * A value that swings 0 → 1 → 0 forever while `active`, for gentle idle motion (Tama breathing, the wind chime);
 * it stays at 0 with Reduce Motion.
 */
export function useIdleLoop(active: boolean, duration: number): Animated.Value {
  const reduced = useReducedMotion();
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active || reduced) {
      value.setValue(0);
      return;
    }
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: 1, duration, easing: ease, useNativeDriver: true }),
        Animated.timing(value, { toValue: 0, duration, easing: ease, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, reduced, duration, value]);
  return value;
}

/** Sways its children gently from the top, like something hanging in a breeze. */
export function Sway({ children, degrees = 4, duration = 1800 }: { children: ReactNode; degrees?: number; duration?: number }) {
  const swing = useIdleLoop(true, duration);
  // 0 (at rest, and with Reduce Motion) hangs straight; the loop swings out to either side and back.
  const rotate = swing.interpolate({
    inputRange: [0, 0.25, 0.75, 1],
    outputRange: ['0deg', `${degrees}deg`, `-${degrees}deg`, '0deg'],
  });
  return <Animated.View style={{ transformOrigin: 'top', transform: [{ rotate }] }}>{children}</Animated.View>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type SquishPressableProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> };

/** A Pressable that squishes a little while pressed (not at all with Reduce Motion). */
export function SquishPressable({ style, onPressIn, onPressOut, ...props }: SquishPressableProps) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const [held, setHeld] = useState(false);
  const springTo = (toValue: number) =>
    // No bounce: pressing settles exactly at 0.96 (it used to dip to 0.94) and releasing never overshoots 1.
    Animated.spring(scale, { toValue, speed: 40, bounciness: 0, useNativeDriver: true }).start();
  return (
    <AnimatedPressable
      {...props}
      onPressIn={(event) => {
        if (!reduced) springTo(0.96);
        else setHeld(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        springTo(1);
        setHeld(false);
        onPressOut?.(event);
      }}
      // With Reduce Motion nothing squishes, so the press shows as it does elsewhere. (An animated component takes no
      // style function, hence the state.)
      style={[style, { transform: [{ scale }] }, reduced && held && { opacity: PRESSED_OPACITY }]}
    />
  );
}
