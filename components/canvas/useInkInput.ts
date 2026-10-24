import { useEffect, useRef, useState, type ComponentRef } from 'react';
import type { GestureResponderEvent, View, ViewProps } from 'react-native';

import { hasSeenPencil, startPencilTracking, touchKind } from '@/services/nativeInput';
import { appendPoint, isRestingTouch, pencilModeDecision, shouldYieldToNewTouch } from '@/utils/ink';
import type { Point } from '@/utils/strokeLabels';

interface ActiveStroke {
  touchId: string;
  points: Point[];
  startedAt: number;
  /** Drawn with Apple Pencil (installed app only). */
  pencil: boolean;
}

interface InkInputOptions {
  /** Maps a touch, in points from the surface's top-left corner, to a stored point. */
  toPoint: (x: number, y: number) => Point;
  onStrokeEnd: (stroke: Point[]) => void;
  /**
   * Pencil Mode: Apple Pencil draws and, once used, fingers don't (installed app); otherwise a newer touch
   * replaces a resting one, and motionless holds are discarded.
   */
  palmGuard: boolean;
  disabled: boolean;
}

/**
 * Pen / finger input for a writing surface: one stroke at a time, collected with the responder system
 * (what PanResponder wraps) so multi-touch starts and ends reach the palm guard. The installed app tells
 * Apple Pencil from fingers (`services/nativeInput.ts`); Expo Go cannot, so there the guard works from
 * timing and movement (`utils/ink.ts`). Spread
 * `responderProps` on the surface view and give it `viewRef`.
 */
export function useInkInput({ toPoint, onStrokeEnd, palmGuard, disabled }: InkInputOptions) {
  const [active, setActive] = useState<ActiveStroke | null>(null);
  // Mirrors `active` so consecutive touch events in one frame see each other's changes.
  const activeRef = useRef<ActiveStroke | null>(null);
  const viewRef = useRef<ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (palmGuard) startPencilTracking();
  }, [palmGuard]);

  const update = (stroke: ActiveStroke | null) => {
    activeRef.current = stroke;
    setActive(stroke);
  };

  const measure = () =>
    viewRef.current?.measureInWindow((x, y) => {
      origin.current = { x, y };
    });

  const pointAt = (pageX: number, pageY: number) => toPoint(pageX - origin.current.x, pageY - origin.current.y);

  const finish = (timestamp: number) => {
    const stroke = activeRef.current;
    update(null);
    if (!stroke) return;
    if (palmGuard && !stroke.pencil && isRestingTouch(stroke.points, timestamp - stroke.startedAt)) return;
    onStrokeEnd(stroke.points);
  };

  const startTouch = (event: GestureResponderEvent) => {
    const touch = event.nativeEvent.changedTouches[event.nativeEvent.changedTouches.length - 1];
    if (!touch) return;
    const touchId = String(touch.identifier);
    const current = activeRef.current;
    if (current?.touchId === touchId) return; // already started by the grant
    const kind = palmGuard ? touchKind(touch.pageX, touch.pageY) : null;
    const decision = pencilModeDecision(kind, hasSeenPencil());
    if (decision === 'ignore') return;
    // A new touch draws if it is the Pencil, if nothing is drawing, or, in Pencil Mode, if the current
    // "stroke" has barely moved (a palm that landed before the Pencil). Otherwise it is a second finger or
    // a palm: ignore it.
    if (decision === 'draw' || !current || (palmGuard && shouldYieldToNewTouch(current.points))) {
      update({
        touchId,
        points: [pointAt(touch.pageX, touch.pageY)],
        startedAt: touch.timestamp,
        pencil: kind === 'pencil',
      });
    }
  };

  const moveTouch = (event: GestureResponderEvent) => {
    const current = activeRef.current;
    if (!current) return;
    const touch = event.nativeEvent.touches.find((t) => String(t.identifier) === current.touchId);
    if (!touch) return;
    const points = appendPoint(current.points, pointAt(touch.pageX, touch.pageY));
    if (points !== current.points) update({ ...current, points });
  };

  const endTouch = (event: GestureResponderEvent) => {
    const current = activeRef.current;
    const touch = current && event.nativeEvent.changedTouches.find((t) => String(t.identifier) === current.touchId);
    if (touch) finish(touch.timestamp);
  };

  /** All touches lifted or the gesture was taken away. Times come from touches (ms); events carry none. */
  const endAll = (event: GestureResponderEvent) => finish(event.nativeEvent.changedTouches[0]?.timestamp ?? 0);

  const responderProps: ViewProps = {
    onLayout: measure,
    onStartShouldSetResponder: () => !disabled,
    onStartShouldSetResponderCapture: () => !disabled,
    onMoveShouldSetResponder: () => !disabled,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (event) => {
      measure();
      startTouch(event);
    },
    onResponderStart: startTouch,
    onResponderMove: moveTouch,
    onResponderEnd: endTouch,
    onResponderRelease: endAll,
    onResponderTerminate: endAll,
  };

  return { activePoints: active?.points ?? null, viewRef, responderProps };
}
