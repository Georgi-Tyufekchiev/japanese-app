import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { G, Line, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/hooks/useTheme';
import { smoothPath } from '@/utils/ink';
import { cellAt, cellOrigin, sheetSize, toCellStroke, traceOpacity, type SheetLayout } from '@/utils/practiceSheet';
import type { Point } from '@/utils/strokeLabels';

import { CANVAS_VIEWBOX, INK_WIDTH, InkLayer } from './KanjiCanvas';
import { ReferenceLayer } from './StrokePlayer';
import { useInkInput } from './useInkInput';

const HALF = CANVAS_VIEWBOX / 2;

interface PracticeSheetCanvasProps {
  layout: SheetLayout;
  /** Strokes per square, each in the square's 109x109 box. */
  cells: Point[][][];
  strokePaths: string[];
  palmGuard: boolean;
  onStrokeEnd: (index: number, stroke: Point[]) => void;
}

interface SquareProps {
  x: number;
  y: number;
  scale: number;
  strokes: Point[][];
  strokePaths: string[];
  /** Opacity of the faded model to trace; 0 for an empty square. */
  trace: number;
}

/** One square, drawn in its own 109 box; only re-renders when its strokes change. */
const Square = memo(function Square({ x, y, scale, strokes, strokePaths, trace }: SquareProps) {
  const { colors } = useTheme();
  return (
    <G transform={`translate(${x} ${y}) scale(${scale})`}>
      <Rect
        x={0}
        y={0}
        width={CANVAS_VIEWBOX}
        height={CANVAS_VIEWBOX}
        rx={8}
        fill={colors.surface}
        stroke={colors.border}
        strokeWidth={0.8}
      />
      <Line x1={HALF} y1={0} x2={HALF} y2={CANVAS_VIEWBOX} stroke={colors.gridLine} strokeWidth={0.6} strokeDasharray="2.5 2.5" />
      <Line x1={0} y1={HALF} x2={CANVAS_VIEWBOX} y2={HALF} stroke={colors.gridLine} strokeWidth={0.6} strokeDasharray="2.5 2.5" />
      {trace > 0 ? <ReferenceLayer strokePaths={strokePaths} color={colors.text} opacity={trace} /> : null}
      <InkLayer strokes={strokes} color={colors.text} />
    </G>
  );
});

/** Shared empty stroke list, so untouched squares keep their memoised render. */
const NO_STROKES: Point[][] = [];

/**
 * A page of practice squares as ONE writing surface: each stroke goes to the square it starts in. A single
 * surface lets Pencil Mode's palm guard see the palm and the pen together wherever they land on the page;
 * separate canvases would each let a resting palm draw.
 */
export function PracticeSheetCanvas({ layout, cells, strokePaths, palmGuard, onStrokeEnd }: PracticeSheetCanvasProps) {
  const { colors } = useTheme();
  const { width, height } = sheetSize(layout);
  // Ink is collected in square units (109 per square side), so the jitter filter and palm guard thresholds
  // mean the same as on a writing canvas the size of one square.
  const scale = layout.cell / CANVAS_VIEWBOX;
  const { activePoints, viewRef, responderProps } = useInkInput({
    toPoint: (x, y) => [Math.min(width, Math.max(0, x)) / scale, Math.min(height, Math.max(0, y)) / scale],
    onStrokeEnd: (stroke) => {
      const points = stroke.map(([x, y]): Point => [x * scale, y * scale]);
      const index = cellAt(points[0], layout);
      onStrokeEnd(index, toCellStroke(points, index, layout));
    },
    palmGuard,
    disabled: false,
  });
  const count = layout.columns * layout.rows;

  return (
    <View ref={viewRef} style={{ width, height }} accessible accessibilityLabel="Practice sheet" {...responderProps}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width={width} height={height}>
          {Array.from({ length: count }, (_, index) => (
            <Square
              key={index}
              x={cellOrigin(index, layout)[0]}
              y={cellOrigin(index, layout)[1]}
              scale={scale}
              strokes={cells[index] ?? NO_STROKES}
              strokePaths={strokePaths}
              trace={traceOpacity(index, layout.columns)}
            />
          ))}
          {activePoints ? (
            <G transform={`scale(${scale})`}>
              <Path
                d={smoothPath(activePoints)}
                stroke={colors.text}
                strokeWidth={INK_WIDTH}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </G>
          ) : null}
        </Svg>
      </View>
    </View>
  );
}
