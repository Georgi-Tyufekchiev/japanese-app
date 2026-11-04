import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import { giftAt, type Gift, type Season } from '@/utils/garden';
import type { CatState } from '@/utils/journey';
import { TOTAL_LEGS } from '@/utils/roads';
import { TOKAIDO } from '@/utils/tokaido';

import { useShop } from '../../shop/store';
import { Moon } from '../garden/art/Life';
import { SceneDefs } from '../garden/art/Scenery';
import { TamaDefs } from '../garden/art/Tama';
import { VEILS, type TimeOfDay, type Weather } from '../garden/life';
import { ParticleLayer } from '../garden/ParticleLayer';
import { paletteVars } from '../garden/palette';
import { printFor } from '../garden/prints';
import { isBuilt } from '../shop/shopUi';
import { GiftMark, Hanko, Ring, StallTag, TamaOnMap, TeaMark } from './art/Stamps';
import { MapLabels, RouteMap } from './art/RouteMap';
import { dayLabel, reachedOn } from './days';
import { isSeaAt, seaPoints, smoothPath } from './geography';
import { PAPER, STATION_POINTS, routePath } from './route';
import { stockByStation, tamaOnRoute } from './stamps';
import { clampView, keepVisible, markScale, MAX_ZOOM, pan, startingView, viewBox, wholeSheet, zoomAt, type View } from './view';

/**
 * The Journey view (docs/pc-garden-journey.md 2): the Tōkaidō as a painted sheet. It opens on the stretch walked and the
 * stations just ahead; the wheel zooms, a drag pans, `0` shows the whole road. The route is inked up to where the journey
 * stands and dotted beyond. A reached station is a red hanko with its kanji, a station ahead a small ring; Tama walks the
 * next leg while away and sits at the station otherwise. Hovering a reached station shows its print, clicking it opens
 * the postcard in the side pane. Keys other than zoom are handled by the Garden view, which owns the shortcuts: ← / →
 * step along the route (← goes west, toward 京都), Enter opens the postcard of the station.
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
  teaLegs,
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
  /** Stations where Tama had tea (docs/daily-games.md 6). */
  teaLegs?: ReadonlySet<number>;
  onSelect: (station: number) => void;
  onOpen: (station: number) => void;
  onTama: () => void;
}) {
  const veil = VEILS[time];
  const night = veil.stars;
  const stage = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<number | null>(null);
  const [view, setView] = useState<View>(() => startingView(legs));
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const seenStock = useShop((s) => s.shop.seenStockStation);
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

  // The station in hand stays in sight when the arrow keys step to it.
  useEffect(() => {
    setView((now) => keepVisible(now, STATION_POINTS[selected]));
  }, [selected]);

  const box = viewBox(view);
  /** A point of the screen as a point of the map. */
  const toMap = (clientX: number, clientY: number) => {
    const rect = svg.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    return { x: box.x + ((clientX - rect.left) / rect.width) * box.w, y: box.y + ((clientY - rect.top) / rect.height) * box.h };
  };
  const zoomBy = (factor: number, around?: { x: number; y: number }) => setView((now) => zoomAt(now, factor, around ?? { x: now.cx, y: now.cy }));

  // The wheel zooms around the pointer (a listener of its own: React's is passive and can't stop the page scrolling).
  const latest = useRef({ toMap, zoomBy });
  latest.current = { toMap, zoomBy };
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      latest.current.zoomBy(event.deltaY < 0 ? 1.25 : 0.8, latest.current.toMap(event.clientX, event.clientY));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // + / - / 0 (the Garden view owns the other keys).
  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  keys.current = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
    if (event.key === '+' || event.key === '=') zoomBy(1.4);
    else if (event.key === '-') zoomBy(1 / 1.4);
    else if (event.key === '0') setView(wholeSheet());
    else if (event.key === 'f' || event.key === 'F') setView(startingView(legs));
    else return;
    event.preventDefault();
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const k = markScale(view.zoom);
  const stock = useMemo(() => stockByStation(isBuilt), []);
  const seaPath = useMemo(() => smoothPath(seaPoints(), true), []);
  const tama = tamaOnRoute(cat, legs, minutes / 1440);
  const stop = TOKAIDO[selected];
  const reached = selected <= legs;
  const date = dayLabel(reachedOn(studyDays, selected));
  const point = STATION_POINTS[selected];
  const tip = hover !== null && hover <= legs ? hover : null;
  const here = stock.get(selected) ?? 0;
  // A 土産 tag only where it matters: the station in hand, and stock that arrived since the shop was last opened.
  const arrived = STATION_POINTS.map((_, i) => i).filter((i) => stock.has(i) && i > seenStock && i <= legs);
  const tagged = [...new Set([...arrived.slice(-3), ...(stock.has(selected) ? [selected] : [])])];
  return (
    <div className="journey-wrap">
      <div className="journey-stage" ref={stage}>
        <svg
          ref={svg}
          className="journey-map"
          viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
          role="group"
          aria-label="The Tōkaidō, 55 stations from 日本橋 to 京都"
          style={{ ...paletteVars(season), '--journey-ink': night ? '#E3DCC8' : 'var(--g-ink)', '--journey-label': night ? '#CBD3E6' : 'var(--g-soft)' } as CSSProperties}
          onPointerDown={(event) => {
            if (event.button !== 0 || view.zoom <= 1) return;
            drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
          }}
          onPointerMove={(event) => {
            const d = drag.current;
            if (!d || d.id !== event.pointerId) return;
            const rect = svg.current?.getBoundingClientRect();
            if (!rect) return;
            const dx = event.clientX - d.x;
            const dy = event.clientY - d.y;
            if (!d.moved && Math.hypot(dx, dy) < 4) return;
            d.moved = true;
            d.x = event.clientX;
            d.y = event.clientY;
            setView((now) => pan(now, (-dx * box.w) / rect.width, (-dy * box.h) / rect.height));
          }}
          onPointerUp={() => {
            // A drag that moved must not count as a click on the station under it.
            window.setTimeout(() => (drag.current = null), 0);
          }}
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
          <rect width={PAPER.width} height={PAPER.height} fill={veil.colour} opacity={night ? 0.5 : veil.opacity} pointerEvents="none" />
          {night && <path d={seaPath} fill="#0F1F45" opacity={0.34} pointerEvents="none" />}
          <MapLabels />
          {night && <Stars />}
          {night && <Moon x={PAPER.width - 230} y={92} />}
          <path d={routePath(0, TOTAL_LEGS)} className="journey-route ahead" />
          <path d={routePath(0, Math.min(legs, TOTAL_LEGS))} className="journey-route walked" />
          <g filter="url(#j-ink)">
            {STATION_POINTS.map((_, i) => (i <= legs ? <Hanko key={i} station={i} selected={i === selected} k={k} /> : <Ring key={i} station={i} k={k} />))}
          </g>
          {tagged.map((i) => (
            <StallTag key={`t${i}`} station={i} count={stock.get(i) ?? 0} k={k} />
          ))}
          {STATION_POINTS.map((_, i) => (i <= legs && giftAt('tokaido', i) && gifts.has(giftAt('tokaido', i)!.gift) ? <GiftMark key={`g${i}`} station={i} k={k} /> : null))}
          {STATION_POINTS.map((_, i) => (i <= legs && teaLegs?.has(i) ? <TeaMark key={`tea${i}`} station={i} k={k} /> : null))}
          <circle cx={point.x} cy={point.y} r={20 * k} className="journey-focus" style={{ strokeWidth: 3 * k }} pointerEvents="none" />
          <text x={point.x} y={point.y - 30 * k} textAnchor="middle" lang="ja" className="journey-name" style={{ fontSize: 22 * k }} pointerEvents="none">
            {stop.name}
          </text>
          <TamaOnMap tama={tama} onTama={onTama} k={k} />
          {STATION_POINTS.map((p, i) => (
            <circle
              key={`h${i}`}
              cx={p.x}
              cy={p.y}
              r={14 * k}
              className={`journey-hit${i <= legs ? ' reached' : ''}`}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover((now) => (now === i ? null : now))}
              onClick={() => {
                if (drag.current?.moved) return;
                if (i <= legs) onOpen(i);
                else onSelect(i);
              }}
            >
              <title>{`${TOKAIDO[i].name} · station ${i}`}</title>
            </circle>
          ))}
        </svg>
        {size.w > 0 && <ParticleLayer season={season} weather={weather === 'wind' ? 'fair' : weather} width={size.w} height={size.h} />}
        {tip !== null && <PrintCard station={tip} date={dayLabel(reachedOn(studyDays, tip))} box={box} />}
        <div className="journey-zoom" role="group" aria-label="Zoom">
          <button className="journey-zoom-button" onClick={() => zoomBy(1.4)} disabled={view.zoom >= MAX_ZOOM} aria-label="Zoom in" title="Zoom in (+)">
            +
          </button>
          <button className="journey-zoom-button" onClick={() => zoomBy(1 / 1.4)} disabled={view.zoom <= 1} aria-label="Zoom out" title="Zoom out (-)">
            −
          </button>
          <button className="journey-zoom-button wide" onClick={() => setView(clampView(view.zoom > 1 ? wholeSheet() : startingView(legs)))} title="The whole road (0), or back to where you are (F)">
            {view.zoom > 1 ? '全' : '今'}
          </button>
        </div>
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
        {here > 0 && (
          <span>
            {' '}
            · <span lang="ja">土産</span>: {here === 1 ? 'one new thing' : `${here} new things`} for the stall {reached ? 'came from here' : 'will come from here'}
          </span>
        )}
        <span className="muted journey-caption-keys">
          <kbd>←</kbd> <kbd>→</kbd> step · <kbd>Enter</kbd> postcard · wheel or <kbd>+</kbd> <kbd>-</kbd> zoom · <kbd>0</kbd> whole road · <kbd>R</kbd> back
        </span>
      </p>
    </div>
  );
}

/** The print of a reached station as a card beside it: name, reading, print title, the day reached. */
function PrintCard({ station, date, box }: { station: number; date: string | null; box: { x: number; y: number; w: number; h: number } }) {
  const stop = TOKAIDO[station];
  const p = STATION_POINTS[station];
  const url = printFor(station);
  const fx = (p.x - box.x) / box.w;
  const fy = (p.y - box.y) / box.h;
  const below = fy < 0.45;
  return (
    <div
      className="journey-card"
      style={{ left: `${Math.min(88, Math.max(12, fx * 100))}%`, top: `${fy * 100}%`, transform: below ? 'translate(-50%, 28px)' : 'translate(-50%, calc(-100% - 28px))' }}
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
