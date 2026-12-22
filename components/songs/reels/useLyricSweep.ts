import { useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';

import { sweepNeedsSync, type SweepAnchor } from '@/utils/reelsPlay';

/** The karaoke sweep over the line being sung (0..1), kept in step with the video. The screens leave it alone under Reduce Motion. */
export interface LyricSweep {
  value: Animated.Value;
  /** Stops it where it is, or (`full`) with the whole line bright. */
  stop: (full: boolean) => void;
  /** A new line: the sweep starts over; `dim` leaves the line dim until it is sung. */
  startOver: (dim: boolean) => void;
  /** The video is `fraction` into the line: the animation starts again only when it is off by too much. */
  follow: (fraction: number, sweepMs: number) => void;
}

export function useLyricSweep(): LyricSweep {
  const [value] = useState(() => new Animated.Value(1));
  const anchor = useRef<SweepAnchor | null>(null);
  useEffect(() => () => value.stopAnimation(), [value]);

  const stop = (full: boolean) => {
    value.stopAnimation();
    anchor.current = null;
    if (full) value.setValue(1);
  };
  const startOver = (dim: boolean) => {
    anchor.current = null;
    if (dim) value.setValue(0);
  };
  const follow = (fraction: number, sweepMs: number) => {
    if (fraction >= 1) {
      stop(true);
      return;
    }
    const now = Date.now();
    if (!sweepNeedsSync(anchor.current, fraction, now, sweepMs)) return;
    anchor.current = { fraction, at: now };
    value.stopAnimation();
    value.setValue(fraction);
    Animated.timing(value, { toValue: 1, duration: Math.max(1, (1 - fraction) * sweepMs), easing: Easing.linear, useNativeDriver: true }).start();
  };
  return { value, stop, startOver, follow };
}
