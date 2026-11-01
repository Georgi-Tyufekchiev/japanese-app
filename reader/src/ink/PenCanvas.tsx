import { memo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { create } from 'zustand';

import { appendPoint } from '@/utils/ink';
import type { Point } from '@/utils/strokeLabels';

import { inkWidth, startsStroke, strokeSegments, type InkStroke } from './pen';

/** The KanjiVG box: drawn points and reference paths share it at any canvas size. */
export const VIEWBOX = 109;
const HALF = VIEWBOX / 2;

/** Whether the pen has drawn since Study opened: from then on only the pen draws (as the Pencil in KanjiApp). */
export const usePenStore = create<{ penSeen: boolean; sawPen: () => void }>((set) => ({
  penSeen: false,
  sawPen: () => set({ penSeen: true }),
}));

export const InkLayer = memo(function InkLayer({ strokes }: { strokes: InkStroke[] }) {
  return (
    <>
      {strokes.flatMap((stroke, i) =>
        strokeSegments(stroke).map((segment, j) => (
          <path key={`${i}:${j}`} d={segment.d} strokeWidth={segment.width} className="ink" />
        )),
      )}
    </>
  );
});

/**
 * A square writing surface for the pen (docs/pc-reader.md 4.9): DOM pointer events with coalesced points, pointer
 * capture, `touch-action: none`, and no context menu (Windows opens one on a pen's press-and-hold).
 */
export function PenCanvas({
  size,
  strokes,
  onStrokeEnd,
  showGrid = true,
  disabled = false,
  underlay,
  overlay,
  children,
}: {
  size: number;
  strokes: InkStroke[];
  onStrokeEnd: (stroke: InkStroke) => void;
  showGrid?: boolean;
  disabled?: boolean;
  /** SVG beneath the ink (the outline), in viewBox units. */
  underlay?: ReactNode;
  /** SVG above the ink (the replay, the revealed reference), in viewBox units. */
  overlay?: ReactNode;
  /** Positioned over the canvas, such as the stroke counter. */
  children?: ReactNode;
}) {
  const { penSeen, sawPen } = usePenStore();
  const svg = useRef<SVGSVGElement>(null);
  const active = useRef<{ id: number; type: string; stroke: InkStroke } | null>(null);
  const [, redraw] = useState(0);
  const frame = useRef(0);

  const toPoint = (event: { clientX: number; clientY: number }): Point => {
    const rect = svg.current!.getBoundingClientRect();
    const clamp = (n: number) => Math.min(VIEWBOX, Math.max(0, n));
    return [clamp(((event.clientX - rect.left) * VIEWBOX) / rect.width), clamp(((event.clientY - rect.top) * VIEWBOX) / rect.height)];
  };

  const schedule = () => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      redraw((n) => n + 1);
    });
  };

  const down = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (disabled || active.current || !startsStroke(event.pointerType, penSeen)) return;
    if (event.pointerType === 'pen') sawPen();
    event.currentTarget.setPointerCapture(event.pointerId);
    active.current = {
      id: event.pointerId,
      type: event.pointerType,
      stroke: { points: [toPoint(event)], widths: [inkWidth(event.pointerType, event.pressure)] },
    };
    schedule();
  };

  const move = (event: ReactPointerEvent<SVGSVGElement>) => {
    const current = active.current;
    if (!current || event.pointerId !== current.id) return;
    const events = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const e of events.length > 0 ? events : [event.nativeEvent]) {
      const points = appendPoint(current.stroke.points, toPoint(e));
      if (points === current.stroke.points) continue;
      current.stroke = { points, widths: [...current.stroke.widths, inkWidth(current.type, e.pressure)] };
    }
    schedule();
  };

  const up = (event: ReactPointerEvent<SVGSVGElement>, keep: boolean) => {
    const current = active.current;
    if (!current || event.pointerId !== current.id) return;
    active.current = null;
    if (keep && current.stroke.points.length > 0) onStrokeEnd(current.stroke);
    schedule();
  };

  return (
    <div className="pen-canvas" style={{ width: size, height: size }}>
      <svg
        ref={svg}
        viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}
        width={size}
        height={size}
        role="img"
        aria-label="Writing canvas"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => up(e, true)}
        onPointerCancel={(e) => up(e, false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {showGrid && (
          <g className="grid-lines">
            <line x1={HALF} y1={0} x2={HALF} y2={VIEWBOX} />
            <line x1={0} y1={HALF} x2={VIEWBOX} y2={HALF} />
          </g>
        )}
        {underlay}
        <InkLayer strokes={strokes} />
        {active.current &&
          strokeSegments(active.current.stroke).map((segment, i) => (
            <path key={i} d={segment.d} strokeWidth={segment.width} className="ink" />
          ))}
        {overlay}
      </svg>
      {children}
    </div>
  );
}
