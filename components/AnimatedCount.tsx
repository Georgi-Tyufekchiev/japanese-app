import { useEffect, useRef, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';

import { useReducedMotion } from '@/components/Motion';

interface AnimatedCountProps {
  value: number;
  durationMs?: number;
  style?: StyleProp<TextStyle>;
}

/** Counts up from 0 to `value` with an ease-out curve (just shows it with Reduce Motion); a new value counts on from the last. */
export function AnimatedCount({ value, durationMs = 700, style }: AnimatedCountProps) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);
  // Where the last run got to, so a changed value counts on from there instead of restarting at 0.
  const reached = useRef(0);

  useEffect(() => {
    if (reduced) return;
    let frame = 0;
    const from = reached.current;
    const started = Date.now();
    const tick = () => {
      const progress = Math.min(1, (Date.now() - started) / durationMs);
      const next = Math.round(from + (value - from) * (1 - (1 - progress) ** 3));
      reached.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, durationMs, reduced]);

  return (
    <Text style={[{ fontVariant: ['tabular-nums'] }, style]} accessibilityLabel={String(value)}>
      {reduced ? value : shown}
    </Text>
  );
}
