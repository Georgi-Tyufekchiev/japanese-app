import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

export interface GradientStop {
  offset: number;
  color: string;
  opacity?: number;
}

interface GradientProps {
  /** Unique among the gradients on screen. */
  id: string;
  stops: readonly GradientStop[];
  /** The direction as a vector over the box: from (x1, y1) to (x2, y2), each 0..1. Top to bottom by default. */
  from?: readonly [number, number];
  to?: readonly [number, number];
  style?: StyleProp<ViewStyle>;
}

/** A gradient that fills its box (react-native-svg: no extra native module). It takes no touches. */
export function Gradient({ id, stops, from = [0, 0], to = [0, 1], style }: GradientProps) {
  return (
    <Svg style={[StyleSheet.absoluteFill, style]} width="100%" height="100%" preserveAspectRatio="none" pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]}>
          {stops.map((stop, n) => (
            <Stop key={n} offset={stop.offset} stopColor={stop.color} stopOpacity={stop.opacity ?? 1} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}
