import { memo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { useTheme } from '@/hooks/useTheme';
import { appendPoint, isRestingTouch, shouldYieldToNewTouch, smoothPath } from '@/utils/ink';
import type { Point } from '@/utils/strokeLabels';

/** Drawn strokes use the KanjiVG 109x109 box, so reference paths overlay them at any canvas size. */
export const CANVAS_VIEWBOX = 109;
const HALF = CANVAS_VIEWBOX / 2;
const INK_WIDTH = 3.6;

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

interface ActiveStroke {
  touchId: string;
  points: Point[];
  startedAt: number;
}

/** Finished strokes only re-render when one is added or removed, not on every touch move. */
const InkLayer = memo(function InkLayer({ strokes, color }: { strokes: Point[][]; color: string }) {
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
 * Square writing canvas with touch / Apple Pencil input. Strokes are collected with the responder
 * system and smoothed with quadratic curves. Expo Go cannot tell a Pencil from a
 * finger, so Pencil Mode guards against the palm with timing and movement heuristics instead.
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
  const [active, setActive] = useState<ActiveStroke | null>(null);
  // Mirrors `active` so consecutive touch events in one frame see each other's changes.
  const activeRef = useRef<ActiveStroke | null>(null);
  const viewRef = useRef<ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });

  const update = (stroke: ActiveStroke | null) => {
    activeRef.current = stroke;
    setActive(stroke);
  };

  const measure = () =>
    viewRef.current?.measureInWindow((x, y) => {
      origin.current = { x, y };
    });

  const toPoint = (pageX: number, pageY: number): Point => {
    const scale = CANVAS_VIEWBOX / size;
    const clamp = (n: number) => Math.min(CANVAS_VIEWBOX, Math.max(0, n));
    return [clamp((pageX - origin.current.x) * scale), clamp((pageY - origin.current.y) * scale)];
  };

  const finish = (timestamp: number) => {
    const stroke = activeRef.current;
    update(null);
    if (!stroke) return;
    if (palmGuard && isRestingTouch(stroke.points, timestamp - stroke.startedAt)) return;
    onStrokeEnd(stroke.points);
  };

  const startTouch = (event: GestureResponderEvent) => {
    const touch = event.nativeEvent.changedTouches[event.nativeEvent.changedTouches.length - 1];
    if (!touch) return;
    const touchId = String(touch.identifier);
    const current = activeRef.current;
    if (current?.touchId === touchId) return; // already started by the grant
    // A new touch draws if nothing is drawing, or, in Pencil Mode, if the current "stroke" has barely
    // moved (a palm that landed before the Pencil). Otherwise it is a second finger or a palm: ignore it.
    if (!current || (palmGuard && shouldYieldToNewTouch(current.points))) {
      update({ touchId, points: [toPoint(touch.pageX, touch.pageY)], startedAt: touch.timestamp });
    }
  };

  const moveTouch = (event: GestureResponderEvent) => {
    const current = activeRef.current;
    if (!current) return;
    const touch = event.nativeEvent.touches.find((t) => String(t.identifier) === current.touchId);
    if (!touch) return;
    const points = appendPoint(current.points, toPoint(touch.pageX, touch.pageY));
    if (points !== current.points) update({ ...current, points });
  };

  const endTouch = (event: GestureResponderEvent) => {
    const current = activeRef.current;
    const touch = current && event.nativeEvent.changedTouches.find((t) => String(t.identifier) === current.touchId);
    if (touch) finish(touch.timestamp);
  };

  /** All touches lifted or the gesture was taken away. Times come from touches (ms); events carry none. */
  const endAll = (event: GestureResponderEvent) => finish(event.nativeEvent.changedTouches[0]?.timestamp ?? 0);

  return (
    <View
      ref={viewRef}
      onLayout={() =>
        viewRef.current?.measureInWindow((x, y) => {
          origin.current = { x, y };
        })
      }
      style={[styles.canvas, { width: size, height: size, backgroundColor: colors.surface, borderColor: colors.border }]}
      accessibilityLabel="Writing canvas"
      // The responder system directly (what PanResponder wraps), with multi-touch start/end for the palm guard.
      onStartShouldSetResponder={() => !disabled}
      onStartShouldSetResponderCapture={() => !disabled}
      onMoveShouldSetResponder={() => !disabled}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(event) => {
        measure();
        startTouch(event);
      }}
      onResponderStart={startTouch}
      onResponderMove={moveTouch}
      onResponderEnd={endTouch}
      onResponderRelease={endAll}
      onResponderTerminate={endAll}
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
          {active ? (
            <Path
              d={smoothPath(active.points)}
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
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
