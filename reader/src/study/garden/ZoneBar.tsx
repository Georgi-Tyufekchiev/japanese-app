import { useRef } from 'react';

import type { Zone } from './layout';

/**
 * The scroll's minimap (docs/pc-garden.md 2): the whole scroll as labelled zones with a frame for the view. Click a
 * zone to go there; drag the frame to pan. Thirsty plants show as blue dots on their bed, so watering is never hidden.
 */
export function ZoneBar({
  zones,
  sceneW,
  viewX,
  viewW,
  onGoTo,
  onPan,
}: {
  zones: Zone[];
  sceneW: number;
  viewX: number;
  viewW: number;
  onGoTo: (zone: Zone) => void;
  onPan: (artX: number) => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const panTo = (clientX: number) => {
    const rect = bar.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    onPan(((clientX - rect.left) / rect.width) * sceneW - viewW / 2);
  };

  return (
    <div className="garden-zonebar" ref={bar}>
      {zones.map((zone, i) => (
        <button
          key={zone.id}
          className="garden-zone"
          style={{ flexGrow: zone.width, flexBasis: 0 }}
          title={`${zone.label}${i < 9 ? ` (${i + 1})` : ''}`}
          onClick={() => onGoTo(zone)}
        >
          <span lang="ja" className="garden-zone-label">
            {zone.label}
          </span>
          {(zone.thirsty ?? 0) > 0 && (
            <span className="garden-zone-dots" aria-label={`${zone.thirsty} thirsty`}>
              {Array.from({ length: Math.min(zone.thirsty ?? 0, 5) }, (_, d) => (
                <span key={d} />
              ))}
            </span>
          )}
        </button>
      ))}
      <div
        className="garden-zone-frame"
        style={{ left: `${Math.min(viewX / sceneW, 1 - Math.min(1, viewW / sceneW)) * 100}%`, width: `${Math.min(100, (viewW / sceneW) * 100)}%` }}
        onPointerDown={(event) => {
          dragging.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => dragging.current && panTo(event.clientX)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      />
    </div>
  );
}
