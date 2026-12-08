import { useEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';

import { useReducedMotion } from '@/components/Motion';

/**
 * A value that runs 0 → 1 once each time `trigger` changes, for bars that grow in (transform only, native driver);
 * it is 1 at once with Reduce Motion.
 */
export function useGrow(trigger: unknown): Animated.Value {
  const reduced = useReducedMotion();
  const [grow] = useState(() => new Animated.Value(0));
  useEffect(() => {
    grow.setValue(reduced ? 1 : 0);
    if (reduced) return undefined;
    const animation = Animated.timing(grow, {
      toValue: 1,
      duration: 700,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [grow, reduced, trigger]);
  return grow;
}
