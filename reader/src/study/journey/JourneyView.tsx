import type { CSSProperties } from 'react';

import type { Season } from '@/utils/garden';
import { TOTAL_LEGS } from '@/utils/roads';
import { TOKAIDO } from '@/utils/tokaido';

import { VEILS, type TimeOfDay } from '../garden/life';
import { paletteVars } from '../garden/palette';
import { dayLabel, reachedOn } from './days';
import { PAPER, STATION_POINTS, routePath } from './route';

/**
 * The Journey view (docs/pc-garden-journey.md 2): the whole Tōkaidō on one screen. J1 is the bare sheet: the route inked
 * up to where the journey stands and dotted beyond, and a plain circle for each station (filled when reached). The painting
 * (J2) and the stamps (J3) come later. Keys are handled by the Garden view, which owns the shortcuts: ← / → step along the
 * route (← goes west, toward 京都), Enter opens the postcard of the station.
 */
export function JourneyView({
  legs,
  selected,
  season,
  time,
  studyDays,
  onSelect,
  onOpen,
}: {
  legs: number;
  selected: number;
  season: Season;
  time: TimeOfDay;
  studyDays: string[];
  onSelect: (station: number) => void;
  onOpen: (station: number) => void;
}) {
  const veil = VEILS[time];
  const stop = TOKAIDO[selected];
  const reached = selected <= legs;
  const date = dayLabel(reachedOn(studyDays, selected));
  const point = STATION_POINTS[selected];
  return (
    <div className="journey-wrap">
      <svg
        className="journey-map"
        viewBox={`0 0 ${PAPER.width} ${PAPER.height}`}
        role="group"
        aria-label="The Tōkaidō, 55 stations from 日本橋 to 京都"
        style={{ ...paletteVars(season), '--journey-ink': time === 'night' ? '#E3DCC8' : 'var(--g-ink)' } as CSSProperties}
      >
        <rect width={PAPER.width} height={PAPER.height} fill="#F6F1E7" />
        <rect width={PAPER.width} height={PAPER.height} fill={veil.colour} opacity={veil.opacity} pointerEvents="none" />
        <path d={routePath(0, TOTAL_LEGS)} className="journey-route ahead" />
        <path d={routePath(0, Math.min(legs, TOTAL_LEGS))} className="journey-route walked" />
        {STATION_POINTS.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={i <= legs ? 6 : 5}
            className={`journey-stop${i <= legs ? ' reached' : ''}${i === selected ? ' selected' : ''}`}
            onClick={() => onSelect(i)}
            onDoubleClick={() => onOpen(i)}
          >
            <title>{`${TOKAIDO[i].name} · station ${i}`}</title>
          </circle>
        ))}
        <circle cx={point.x} cy={point.y} r={14} className="journey-focus" pointerEvents="none" />
        <text x={point.x} y={point.y - 22} textAnchor="middle" lang="ja" className="journey-name" pointerEvents="none">
          {stop.name}
        </text>
      </svg>
      <p className="journey-caption" aria-live="polite">
        <span lang="ja" className="journey-caption-name">
          {stop.name}
        </span>{' '}
        <span lang="ja" className="muted">
          ({stop.reading})
        </span>{' '}
        · {selected === 0 ? 'Home, where it starts' : selected >= TOTAL_LEGS ? 'The end of the road' : `Station ${selected} of ${TOTAL_LEGS - 1}`} ·{' '}
        {reached ? (date ? `reached ${date}` : 'home') : `${selected - legs} ${selected - legs === 1 ? 'leg' : 'legs'} ahead`}
        <span className="muted journey-caption-keys">
          <kbd>←</kbd> <kbd>→</kbd> step · <kbd>Enter</kbd> postcard · <kbd>R</kbd> back to the garden
        </span>
      </p>
    </div>
  );
}
