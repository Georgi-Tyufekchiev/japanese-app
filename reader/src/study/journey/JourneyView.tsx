import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import { giftAt, type Gift, type Season } from '@/utils/garden';
import type { CatState } from '@/utils/journey';
import { TOTAL_LEGS } from '@/utils/roads';
import { TOKAIDO } from '@/utils/tokaido';

import { Moon } from '../garden/art/Life';
import { SceneDefs } from '../garden/art/Scenery';
import { TamaDefs } from '../garden/art/Tama';
import { VEILS, type TimeOfDay, type Weather } from '../garden/life';
import { ParticleLayer } from '../garden/ParticleLayer';
import { paletteVars } from '../garden/palette';
import { printFor } from '../garden/prints';
import { isBuilt } from '../shop/shopUi';
import { GiftMark, Hanko, Ring, StallTag, TamaOnMap } from './art/Stamps';
import { RouteMap } from './art/RouteMap';
import { dayLabel, reachedOn } from './days';
import { isSeaAt } from './geography';
import { PAPER, STATION_POINTS, routePath } from './route';
import { stockByStation, tamaOnRoute } from './stamps';

/**
 * The Journey view (docs/pc-garden-journey.md 2): the whole Tōkaidō on one screen. The route is inked up to where the
 * journey stands and dotted beyond. A reached station is a red hanko with its kanji, a station ahead a faint ring; Tama
 * walks the next leg while away and sits at the station otherwise. Hovering a reached station shows its print, clicking
 * it opens the postcard in the side pane. Keys are handled by the Garden view, which owns the shortcuts: ← / → step
 * along the route (← goes west, toward 京都), Enter opens the postcard of the station.
 */
export function JourneyView({
  legs,
  selected,
  season,
  time,
  weather,
  cat,
  gifts,
  studyDays,
  onSelect,
  onOpen,
  onTama,
}: {
  legs: number;
  selected: number;
  season: Season;
  time: TimeOfDay;
  weather: Weather;
  cat: CatState;
  gifts: ReadonlySet<Gift>;
  studyDays: string[];
  onSelect: (station: number) => void;
  onOpen: (station: number) => void;
  onTama: () => void;
}) {
  const veil = VEILS[time];
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<number | null>(null);
  // Minutes since midnight, for Tama's walk along the leg; once a minute is plenty.
  const [minutes, setMinutes] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());
  useEffect(() => {
    const id = setInterval(() => setMinutes(new Date().getHours() * 60 + new Date().getMinutes()), 60_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const stock = useMemo(() => stockByStation(isBuilt), []);
  const tama = tamaOnRoute(cat, legs, minutes / 1440);
  const stop = TOKAIDO[selected];
  const reached = selected <= legs;
  const date = dayLabel(reachedOn(studyDays, selected));
  const point = STATION_POINTS[selected];
  const tip = hover !== null && hover <= legs ? hover : null;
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
          <TamaDefs />
          <filter id="j-grain" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="4" result="n" />
            <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.38  0 0 0 0 0.28  0 0 0 0.16 0" />
          </filter>
          <filter id="j-ink" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="9" result="rough" />
            <feDisplacementMap in="SourceGraphic" in2="rough" scale="2.4" />
          </filter>
          <RouteMap season={season} />
          <rect width={PAPER.width} height={PAPER.height} fill={veil.colour} opacity={veil.opacity} pointerEvents="none" />
          {veil.stars && <Stars />}
          {veil.stars && <Moon x={PAPER.width - 230} />}
          <path d={routePath(0, TOTAL_LEGS)} className="journey-route ahead" />
          <path d={routePath(0, Math.min(legs, TOTAL_LEGS))} className="journey-route walked" />
          <g filter="url(#j-ink)">
            {STATION_POINTS.map((_, i) => (i <= legs ? <Hanko key={i} station={i} selected={i === selected} /> : <Ring key={i} station={i} />))}
          </g>
          {STATION_POINTS.map((_, i) => {
            const count = stock.get(i);
            return count ? <StallTag key={`t${i}`} station={i} count={count} reached={i <= legs} /> : null;
          })}
          {STATION_POINTS.map((_, i) => (i <= legs && giftAt('tokaido', i) && gifts.has(giftAt('tokaido', i)!.gift) ? <GiftMark key={`g${i}`} station={i} /> : null))}
          <circle cx={point.x} cy={point.y} r={19} className="journey-focus" pointerEvents="none" />
          <text x={point.x} y={point.y - 28} textAnchor="middle" lang="ja" className="journey-name" pointerEvents="none">
            {stop.name}
          </text>
          <TamaOnMap tama={tama} onTama={onTama} />
          {STATION_POINTS.map((p, i) => (
            <circle
              key={`h${i}`}
              cx={p.x}
              cy={p.y}
              r={14}
              className={`journey-hit${i <= legs ? ' reached' : ''}`}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover((now) => (now === i ? null : now))}
              onClick={() => (i <= legs ? onOpen(i) : onSelect(i))}
            >
              <title>{`${TOKAIDO[i].name} · station ${i}`}</title>
            </circle>
          ))}
        </svg>
        {size.w > 0 && <ParticleLayer season={season} weather={weather === 'wind' ? 'fair' : weather} width={size.w} height={size.h} />}
        {tip !== null && <PrintCard station={tip} date={dayLabel(reachedOn(studyDays, tip))} />}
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

/** The print of a reached station as a card beside it: name, reading, print title, the day reached. */
function PrintCard({ station, date }: { station: number; date: string | null }) {
  const stop = TOKAIDO[station];
  const p = STATION_POINTS[station];
  const url = printFor(station);
  const below = p.y < 300;
  return (
    <div
      className="journey-card"
      style={{ left: `${Math.min(88, Math.max(12, (p.x / PAPER.width) * 100))}%`, top: `${(p.y / PAPER.height) * 100}%`, transform: below ? 'translate(-50%, 28px)' : 'translate(-50%, calc(-100% - 28px))' }}
      role="tooltip"
    >
      {url && <img src={url} alt="" />}
      <p>
        <span lang="ja" className="journey-card-name">
          {stop.name}
        </span>{' '}
        <span lang="ja" className="muted">
          ({stop.reading})
        </span>
      </p>
      <p className="muted">
        <span lang="ja">{stop.printTitle}</span> · {stop.printTitleEnglish}
        {date ? ` · ${date}` : ''}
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
