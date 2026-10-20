import { useEffect, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';

interface AnimatedCountProps {
  value: number;
  durationMs?: number;
  style?: StyleProp<TextStyle>;
}

/** Counts up from 0 to `value` with an ease-out curve; re-runs when the value changes. */
export function AnimatedCount({ value, durationMs = 700, style }: AnimatedCountProps) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    let frame = 0;
    const started = Date.now();
    const tick = () => {
      const progress = Math.min(1, (Date.now() - started) / durationMs);
      setShown(Math.round(value * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, durationMs]);

  return (
    <Text style={[{ fontVariant: ['tabular-nums'] }, style]} accessibilityLabel={String(value)}>
      {shown}
    </Text>
  );
}
