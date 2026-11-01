import { memo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

import { appendPoint } from '@/utils/ink';
import { cellAt, cellOrigin, sheetSize, toCellStroke, traceOpacity, type SheetLayout } from '@/utils/practiceSheet';

import { InkLayer, VIEWBOX, usePenStore } from './PenCanvas';
import { inkWidth, startsStroke, strokeSegments, type InkStroke } from './pen';
import { ReferenceLayer } from './strokes';

const HALF = VIEWBOX / 2;

const Square = memo(function Square({
  x,
  y,
  scale,
  strokes,
  strokePaths,
  trace,
}: {
  x: number;
  y: number;
  scale: number;
  strokes: InkStroke[];
  strokePaths: string[];
  trace: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <rect className="sheet-square" x={0} y={0} width={VIEWBOX} height={VIEWBOX} rx={4} />
      <g className="grid-lines">
        <line x1={HALF} y1={0} x2={HALF} y2={VIEWBOX} />
        <line x1={0} y1={HALF} x2={VIEWBOX} y2={HALF} />
      </g>
      {trace > 0 && (
        <g opacity={trace}>
          <ReferenceLayer strokePaths={strokePaths} className="sheet-model" />
        </g>
      )}
      <InkLayer strokes={strokes} />
    </g>
  );
});

const NO_STROKES: InkStroke[] = [];

/**
 * A page of practice squares as ONE pen surface (as the phone's PracticeSheetCanvas): each stroke goes to the
 * square it starts in, and the pen-only rule covers the whole page, so a resting hand or the mouse leaves no mark.
 */
export function PenSheet({
  layout,
  cells,
  strokePaths,
  onStrokeEnd,
}: {
  layout: SheetLayout;
  /** Strokes per square, each in the square's 109 x 109 box. */
  cells: InkStroke[][];
  strokePaths: string[];
  onStrokeEnd: (index: number, stroke: InkStroke) => void;
}) {
  const { penSeen, sawPen } = usePenStore();
  const { width, height } = sheetSize(layout);
  const scale = layout.cell / VIEWBOX;
  const svg = useRef<SVGSVGElement>(null);
  // Points are collected in square units (109 per square side), so the jitter filter means what it does on the
  // single canvas.
  const active = useRef<{ id: number; type: string; stroke: InkStroke } | null>(null);
  const [, redraw] = useState(0);
  const frame = useRef(0);

  const toPoint = (event: { clientX: number; clientY: number }): [number, number] => {
    const rect = svg.current!.getBoundingClientRect();
    const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n));
    return [clamp(event.clientX - rect.left, width) / scale, clamp(event.clientY - rect.top, height) / scale];
  };
  const schedule = () => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      redraw((n) => n + 1);
    });
  };

  const down = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (active.current || !startsStroke(event.pointerType, penSeen)) return;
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
    if (keep && current.stroke.points.length > 0) {
      const points = current.stroke.points.map(([x, y]): [number, number] => [x * scale, y * scale]);
      const index = cellAt(points[0], layout);
      onStrokeEnd(index, { points: toCellStroke(points, index, layout), widths: current.stroke.widths });
    }
    schedule();
  };

  const count = layout.columns * layout.rows;
  return (
    <svg
      ref={svg}
      className="pen-sheet"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Practice sheet"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={(e) => up(e, true)}
      onPointerCancel={(e) => up(e, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {Array.from({ length: count }, (_, index) => {
        const [x, y] = cellOrigin(index, layout);
        return (
          <Square
            key={index}
            x={x}
            y={y}
            scale={scale}
            strokes={cells[index] ?? NO_STROKES}
            strokePaths={strokePaths}
            trace={traceOpacity(index, layout.columns)}
          />
        );
      })}
      {active.current && (
        <g transform={`scale(${scale})`}>
          {strokeSegments(active.current.stroke).map((segment, i) => (
            <path key={i} d={segment.d} strokeWidth={segment.width} className="ink" />
          ))}
        </g>
      )}
    </svg>
  );
}
