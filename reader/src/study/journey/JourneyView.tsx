import { useEffect, useRef, useState, type CSSProperties } from 'react';

import type { Season } from '@/utils/garden';
import { TOTAL_LEGS } from '@/utils/roads';
import { TOKAIDO } from '@/utils/tokaido';

import { Moon } from '../garden/art/Life';
import { SceneDefs } from '../garden/art/Scenery';
import { VEILS, type TimeOfDay, type Weather } from '../garden/life';
import { ParticleLayer } from '../garden/ParticleLayer';
import { paletteVars } from '../garden/palette';
import { dayLabel, reachedOn } from './days';
import { RouteMap } from './art/RouteMap';
import { isSeaAt } from './geography';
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
  weather,
  studyDays,
  onSelect,
  onOpen,
}: {
  legs: number;
  selected: number;
  season: Season;
  time: TimeOfDay;
  weather: Weather;
  studyDays: string[];
  onSelect: (station: number) => void;
  onOpen: (station: number) => void;
}) {
  const veil = VEILS[time];
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const stop = TOKAIDO[selected];
  const reached = selected <= legs;
  const date = dayLabel(reachedOn(studyDays, selected));
  const point = STATION_POINTS[selected];
  return (
    <div className="journey-wrap">
      <div className="journey-stage" ref={stage}>
      <svg
        className="journey-map"
        viewBox={`0 0 ${PAPER.width} ${PAPER.height}`}
        role="group"
        aria-label="The Tōkaidō, 55 stations from 日本橋 to 京都"
        style={{ ...paletteVars(season), '--journey-ink': time === 'night' ? '#E3DCC8' : 'var(--g-ink)' } as CSSProperties}
      >
        <SceneDefs />
        <filter id="j-grain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="4" result="n" />
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.38  0 0 0 0 0.28  0 0 0 0.16 0" />
        </filter>
        <RouteMap season={season} />
        <rect width={PAPER.width} height={PAPER.height} fill={veil.colour} opacity={veil.opacity} pointerEvents="none" />
        {veil.stars && <Stars />}
        {veil.stars && <Moon x={PAPER.width - 230} />}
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
      {size.w > 0 && <ParticleLayer season={season} weather={weather === 'wind' ? 'fair' : weather} width={size.w} height={size.h} />}
      </div>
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

/** Stars over the sky strip and the open sea, seeded so they stay put. */
function Stars() {
  const stars: { x: number; y: number; r: number; o: number }[] = [];
  let seed = 17;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 260 && stars.length < 120; i++) {
    const x = random() * PAPER.width;
    const y = random() * PAPER.height;
    if (y < 80 || isSeaAt(x, y)) stars.push({ x, y, r: 0.8 + random() * 1.3, o: 0.55 + random() * 0.4 });
  }
  return (
    <g pointerEvents="none">
      {stars.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={p.r} fill="#FFFFFF" opacity={p.o} />
      ))}
    </g>
  );
}
