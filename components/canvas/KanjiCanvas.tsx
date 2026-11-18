import { memo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { smoothPath } from '@/utils/ink';
import type { Point } from '@/utils/strokeLabels';

import { useInkInput } from './useInkInput';

/** Drawn strokes use the KanjiVG 109x109 box, so reference paths overlay them at any canvas size. */
export const CANVAS_VIEWBOX = 109;
const HALF = CANVAS_VIEWBOX / 2;
/** Ink width in viewBox units. */
export const INK_WIDTH = 3.6;

interface KanjiCanvasProps {
  size: number;
  strokes: Point[][];
  onStrokeEnd: (stroke: Point[]) => void;
  showGrid?: boolean;
  /** Pencil Mode: a newer touch replaces a resting one, and motionless holds are discarded. */
  palmGuard?: boolean;
  disabled?: boolean;
  /** SVG drawn beneath the ink (e.g. the ghost outline), in viewBox units. */
  underlay?: ReactNode;
  /** SVG drawn above the ink (e.g. the stroke replay or revealed reference), in viewBox units. */
  overlay?: ReactNode;
  /** Absolutely positioned views over the canvas, such as the stroke counter. */
  children?: ReactNode;
}

/** Finished strokes only re-render when one is added or removed, not on every touch move. */
export const InkLayer = memo(function InkLayer({ strokes, color }: { strokes: Point[][]; color: string }) {
  return (
    <>
      {strokes.map((stroke, index) => (
        <Path
          key={index}
          d={smoothPath(stroke)}
          stroke={color}
          strokeWidth={INK_WIDTH}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ))}
    </>
  );
});

/**
 * Square writing canvas with touch / Apple Pencil input (`useInkInput`, with Pencil Mode's palm guard).
 * Strokes are smoothed with quadratic curves.
 */
export function KanjiCanvas({
  size,
  strokes,
  onStrokeEnd,
  showGrid = true,
  palmGuard = false,
  disabled = false,
  underlay,
  overlay,
  children,
}: KanjiCanvasProps) {
  const { colors } = useTheme();
  const { activePoints, viewRef, responderProps } = useInkInput({
    toPoint: (x, y) => {
      const scale = CANVAS_VIEWBOX / size;
      const clamp = (n: number) => Math.min(CANVAS_VIEWBOX, Math.max(0, n));
      return [clamp(x * scale), clamp(y * scale)];
    },
    onStrokeEnd,
    palmGuard,
    disabled,
  });

  return (
    <View
      ref={viewRef}
      style={[styles.canvas, { width: size, height: size, backgroundColor: colors.surface, borderColor: colors.border }]}
      accessible
      accessibilityLabel="Writing canvas"
      {...responderProps}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width={size} height={size} viewBox={`0 0 ${CANVAS_VIEWBOX} ${CANVAS_VIEWBOX}`}>
          {showGrid ? (
            <>
              <Line x1={HALF} y1={0} x2={HALF} y2={CANVAS_VIEWBOX} stroke={colors.gridLine} strokeWidth={0.6} strokeDasharray="2.5 2.5" />
              <Line x1={0} y1={HALF} x2={CANVAS_VIEWBOX} y2={HALF} stroke={colors.gridLine} strokeWidth={0.6} strokeDasharray="2.5 2.5" />
            </>
          ) : null}
          {underlay}
          <InkLayer strokes={strokes} color={colors.text} />
          {activePoints ? (
            <Path
              d={smoothPath(activePoints)}
              stroke={colors.text}
              strokeWidth={INK_WIDTH}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ) : null}
          {overlay}
        </Svg>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
