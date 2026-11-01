import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { stageForBox, type Gift, type Season } from '@/utils/garden';
import type { CatState } from '@/utils/journey';

import { inSeason, itemById } from '../../shop/catalogue';
import { newStock } from '../../shop/stock';
import { useShop } from '../../shop/store';
import { useShopContext } from '../shop/ShopProvider';
import { isBuilt, openShop, useArranging, useCameraRequest, usePreview } from '../shop/shopUi';
import { HouseLights } from './art/Backdrop';
import { Fireflies, Glow, LitWindows, Moon, Puddles } from './art/Life';
import { Pond } from './art/Pond';
import { RoadScene } from './art/Road';
import { Backdrop, Gate, GroundDetail, Hill, Plot, SceneDefs, Veranda } from './art/Scenery';
import { PlantDefs } from './art/PlantDefs';
import { GardenItem, hasItemArt, ITEM_VIEW, itemWidth } from './art/ShopItems';
import { Stall } from './art/Stall';
import { TamaDefs } from './art/Tama';
import {
  SCENE_H,
  centerOn,
  clampCamera,
  plantsInView,
  scaleFor,
  slotPositions,
  stallPosition,
  stepZoom,
  zoneByNumber,
  zoomAround,
  ZOOMS,
  type PlacedPlant,
  type ScrollLayout,
  type Zone,
  type Zoom,
} from './layout';
import { VEILS, swayFor, type Changes, type TimeOfDay, type Weather } from './life';
import { ParticleLayer } from './ParticleLayer';
import { paletteVars } from './palette';
import { reachedOn, roadY, stationX } from './roadLayout';
import { TOKAIDO } from '@/utils/tokaido';
import { TOTAL_LEGS } from '@/utils/roads';
import { fittingSlots, previewSlot, shopKoi } from './slotChoice';
import { tooltipParts } from './plantText';
import { nearestLeaf, placeLeaves, type PlacedLeaf } from './treeHit';
import { useTamaScene } from './useTamaScene';
import { ZoneBar } from './ZoneBar';

const CAMERA_KEY = 'onigi.garden.camera';
/** Plant labels are readable from the zone level in; at overview they fade out (docs/pc-garden.md 3.1). */
const LABELS_FROM_SCALE = 0.85;
const PAN_STEP = 200;
const FLY_MS = 350;

interface Camera {
  x: number;
  zoom: Zoom;
}

// Camera and zoom are per-PC conveniences: losing them changes nothing shown (docs/pc-garden.md 0).
function loadCamera(): Camera {
  try {
    const saved = JSON.parse(localStorage.getItem(CAMERA_KEY) ?? 'null') as Camera | null;
    if (saved && typeof saved.x === 'number' && ZOOMS.includes(saved.zoom)) return saved;
  } catch {
    // Storage can be blocked or empty: start at the veranda.
  }
  return { x: 0, zoom: 'zone' };
}

const saveCamera = (camera: Camera) => {
  try {
    localStorage.setItem(CAMERA_KEY, JSON.stringify(camera));
  } catch {
    // Not saved; nothing depends on it.
  }
};

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The click target of a placed item: its box (art units around its foot). */
function hitBox(id: string): { x: number; y: number; width: number; height: number } {
  const [x, y, width, height] = (ITEM_VIEW[id] ?? '-20 -40 40 44').split(' ').map(Number);
  return { x, y, width, height };
}

const typing = (event: KeyboardEvent) => {
  const target = event.target as HTMLElement | null;
  return !!target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
};

/**
 * The garden as a picture scroll (docs/pc-garden.md 2, 3.1): drag to pan, the wheel or + / - to zoom between overview,
 * zone and close, 1–9 to jump to a zone. One SVG for everything pointed at; only what is in view is drawn.
 */
export function Scroll({
  layout,
  season,
  seeds,
  treeSign,
  selectedId,
  picked,
  carrying,
  cat,
  gifts,
  date,
  focus,
  onSelect,
  onOpen,
  onTama,
  audio,
  legs,
  away,
  studyDays,
  onStation,
  time,
  weather,
  changes,
  treeIds,
  koi,
  glowId,
  onGlow,
  onGrove,
}: {
  /** The graduated kanji (the tree's leaves), the pond's koi, and the leaf lit by the grove pane (or by the pointer). */
  treeIds: number[];
  koi: number;
  glowId: number | null;
  onGlow: (kanjiId: number | null) => void;
  /** The tree's sign was clicked: open the grove pane. */
  onGrove: () => void;
  layout: ScrollLayout;
  season: Season;
  seeds: number;
  /** Where Tama's journey stands, the gifts home so far and today's date (all derived, docs/pc-garden.md 0). */
  cat: CatState;
  gifts: ReadonlySet<Gift>;
  date: string;
  /** Fly the camera to a zone each time `n` changes (the gate from Today, "To the gate"). */
  focus: { zone: 'veranda' | 'pond' | 'hill' | 'gate' | 'road' | 'stall'; n: number } | null;
  /** Tama was petted: the side pane shows Tama's card. */
  onTama: () => void;
  /** The garden's sound (when the learner turned it on): the fountain's clack and Tama's purr. */
  audio: { clack: () => void; purr: () => void };
  /** Legs walked, whether Tama is on the road today, the days the learner studied (for the road's dates), and a station's postcard. */
  legs: number;
  away: boolean;
  studyDays: string[];
  onStation: (station: number) => void;
  /** The time of day (the PC's clock, or night in dark mode), the day's weather, and what changed since the last visit. */
  time: TimeOfDay;
  weather: Weather;
  changes: Changes;
  /** The kanji tree's sign: its glyph and how many leaves, or null before the first mastered kanji. */
  treeSign: { glyph: string; count: number } | null;
  selectedId: number | null;
  /** Kanji in the watering can's round (docs/pc-garden.md 3.2), ringed in indigo. */
  picked: ReadonlySet<number>;
  /** The can is in hand: the cursor is the can and a click picks a plant. */
  carrying: boolean;
  /** `additive` when Shift or Ctrl was held: pick it for the can instead of opening the side pane. */
  onSelect: (kanjiId: number, additive: boolean) => void;
  onOpen: (literal: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [camera, setCameraState] = useState<Camera>(loadCamera);
  const [hover, setHover] = useState<PlacedPlant | null>(null);
  const fly = useRef<number | null>(null);
  // The shop in the garden (docs/pc-shop.md): what is placed, what is being tried, what is being arranged.
  const shop = useShop((s) => s.shop);
  const trying = usePreview((s) => s.trying);
  const arrangingId = useArranging((s) => s.itemId);
  const cameraRequest = useCameraRequest((s) => s.target);
  const { coins, leg } = useShopContext();
  const slots = useMemo(() => slotPositions(layout), [layout]);
  const stall = useMemo(() => stallPosition(layout), [layout]);
  const arrangingItem = arrangingId ? itemById(arrangingId) : undefined;
  const ghost = trying?.fits ? previewSlot(trying, slots, shop.placements) : null;
  const freshStock = newStock(shop.seenStockStation, leg).some(isBuilt);
  const tamaScene = useTamaScene({ cat, layout, date, hasYuki: gifts.has('yuki'), onTama, night: time === 'night', rain: weather === 'rain', onPurr: audio.purr });
  // The tree's leaves, found under the pointer within 8 px (docs/pc-garden.md 3.5); the nearest wins.
  const leaves = useMemo(() => placeLeaves(treeIds), [treeIds]);
  const hill = layout.zones.find((z) => z.kind === 'hill');
  const [roadHover, setRoadHover] = useState<number | null>(null);
  // Minutes since midnight, for Tama's walk along the road; once a minute is plenty.
  const [minutes, setMinutes] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());
  useEffect(() => {
    const id = setInterval(() => setMinutes(new Date().getHours() * 60 + new Date().getMinutes()), 60_000);
    return () => clearInterval(id);
  }, []);
  const [leafHover, setLeafHover] = useState<PlacedLeaf | null>(null);
  const dragged = useRef(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { w, h } = size;
  const scale = w > 0 ? scaleFor(camera.zoom, w, h, layout.width) : 1;
  const artW = w / scale;
  const artH = h / scale;
  const x = clampCamera(camera.x, layout.sceneWidth, artW);
  const viewY = camera.zoom === 'close' ? 430 - artH / 2 : SCENE_H - artH;

  const setCamera = useCallback((next: Camera) => {
    setCameraState(next);
    saveCamera(next);
  }, []);

  const stopFly = () => {
    if (fly.current !== null) cancelAnimationFrame(fly.current);
    fly.current = null;
  };
  useEffect(() => stopFly, []);

  /** Glide to a camera x (or jump, with Reduce Motion). */
  const flyTo = (target: number, zoom: Zoom = camera.zoom) => {
    stopFly();
    const nextScale = scaleFor(zoom, w, h, layout.width);
    const goal = clampCamera(target, layout.sceneWidth, w / nextScale);
    if (reducedMotion() || zoom !== camera.zoom) return setCamera({ x: goal, zoom });
    const from = x;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / FLY_MS);
      const eased = 1 - (1 - t) * (1 - t);
      setCameraState({ x: from + (goal - from) * eased, zoom });
      if (t < 1) fly.current = requestAnimationFrame(step);
      else setCamera({ x: goal, zoom });
    };
    fly.current = requestAnimationFrame(step);
  };

  // What a delayed request needs to see: the latest size and camera, not the render it was asked in.
  const latest = useRef({ flyTo, artW, stall, width: layout.sceneWidth });
  latest.current = { flyTo, artW, stall, width: layout.sceneWidth };

  // A request from outside to look at a zone: once the size is known, and again for each new request.
  const focusN = focus?.n;
  const sized = w > 0;
  useEffect(() => {
    if (!focus || !sized) return;
    if (focus.zone === 'stall') {
      // The shop's pane narrows the scroll as it opens: look at the stall once the new size has settled.
      const id = window.setTimeout(() => {
        const now = latest.current;
        if (now.stall) now.flyTo(centerOn(now.stall.x, now.width, now.artW));
      }, 300);
      return () => clearTimeout(id);
    }
    if (focus.zone === 'road') return flyTo(centerOn(stationX(layout.road, Math.min(legs, TOTAL_LEGS)), layout.sceneWidth, artW));
    const zone = layout.zones.find((z) => z.kind === focus.zone);
    if (zone) flyTo(centerOn(zone.x + zone.width / 2, layout.sceneWidth, artW));
    // flyTo and the layout are fresh each render; only a new request (or the first measure) matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusN, sized]);

  // The shop asks the camera to a slot (a preview) or the stall.
  const cameraN = cameraRequest?.n;
  useEffect(() => {
    if (cameraRequest && sized) flyTo(centerOn(cameraRequest.x, layout.sceneWidth, artW));
    // Only a new request matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraN, sized]);

  const zoomBy = (by: 1 | -1, pointerFrac = 0.5) => {
    const zoom = stepZoom(camera.zoom, by);
    if (zoom === camera.zoom) return;
    stopFly();
    const newArtW = w / scaleFor(zoom, w, h, layout.width);
    setCamera({ x: zoomAround(x, artW, newArtW, pointerFrac, layout.sceneWidth), zoom });
  };

  // Wheel: a level in or out per notch, around the pointer. Needs a non-passive listener to stop the page scrolling.
  const lastWheel = useRef(0);
  const wheelHandler = useRef<(event: WheelEvent) => void>(() => undefined);
  wheelHandler.current = (event) => {
    event.preventDefault();
    const now = performance.now();
    if (now - lastWheel.current < 220) return;
    lastWheel.current = now;
    const rect = box.current!.getBoundingClientRect();
    zoomBy(event.deltaY < 0 ? 1 : -1, (event.clientX - rect.left) / rect.width);
  };
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => wheelHandler.current(event);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Keys: arrows pan, + / - zoom, 1–9 jump to a zone, Home the veranda, G the gate.
  const keyHandler = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keyHandler.current = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || typing(event)) return;
    const pan = (event.shiftKey ? 3 : 1) * PAN_STEP;
    const goTo = (zone: Zone | undefined) => zone && flyTo(centerOn(zone.x + zone.width / 2, layout.sceneWidth, artW));
    if (event.key === 'ArrowLeft') flyTo(x - pan);
    else if (event.key === 'ArrowRight') flyTo(x + pan);
    else if (event.key === '+' || event.key === '=') zoomBy(1);
    else if (event.key === '-') zoomBy(-1);
    else if (event.key === 'Home') flyTo(0);
    else if (event.key === 'g' || event.key === 'G') goTo(layout.zones[layout.zones.length - 1]);
    else if (event.key === 'r' || event.key === 'R') flyTo(centerOn(stationX(layout.road, Math.min(legs, TOTAL_LEGS)), layout.sceneWidth, artW));
    else if (/^[1-9]$/.test(event.key)) goTo(zoneByNumber(layout.zones, Number(event.key)));
    else return;
    event.preventDefault();
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keyHandler.current(event);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Drag to pan: capture the pointer only once it really moves, so a plain click still reaches the plant.
  const drag = useRef<{ id: number; startX: number; camX: number; moved: boolean } | null>(null);

  const visible = useMemo(() => plantsInView(layout.plants, x - 60, x + artW + 60), [layout.plants, x, artW]);
  const zonesInView = layout.zones.filter((z) => z.x + z.width >= x - 120 && z.x <= x + artW + 120);
  const showLabels = scale >= LABELS_FROM_SCALE;
  // Placed items in view that show now: seasonal ones wait in their slot unseen out of season; baskets and koi are drawn
  // by the veranda and the pond.
  const placedInView = Object.entries(shop.placements).flatMap(([slotId, itemId]) => {
    const item = itemById(itemId);
    const slot = slots.find((s) => s.id === slotId);
    if (!item || !slot || !hasItemArt(item.id) || item.fits?.includes('basket') || item.fits?.includes('koi')) return [];
    if (slot.x < x - 120 || slot.x > x + artW + 120 || !inSeason(item, season)) return [];
    return [{ item, slot }];
  });
  const basketItem = trying?.fits?.includes('basket') ? trying : itemById(shop.placements['veranda.basket'] ?? '');
  const basketId = basketItem && inSeason(basketItem, season) ? basketItem.id : undefined;
  const pondKoi = [...shopKoi(shop.placements), ...(trying?.fits?.includes('koi') && !Object.values(shop.placements).includes(trying.id) ? [trying.id] : [])];
  const nightLights = placedInView.filter(({ item }) => item.id === 'oki-doro' || item.id === 'yukimi-doro');
  const veil = VEILS[time];
  /** What the plant did since the last visit: pressed in, unfurled into its next stage, or perked up after watering. */
  const changeClass = (id: number) =>
    changes.added.has(id) ? 'garden-pop' : changes.grew.has(id) ? 'garden-unfurl' : changes.watered.has(id) ? 'garden-perk' : undefined;
  const sx = (ax: number) => (ax - x) * scale;
  const sy = (ay: number) => (ay - viewY) * scale;

  const focusPlant = (placed: PlacedPlant) => {
    if (placed.x < x + 40 || placed.x > x + artW - 40) flyTo(centerOn(placed.x, layout.sceneWidth, artW));
  };

  const plotSign = (zone: Zone) => ({ text: `${zone.label.replace('畑 ', '')}`, ax: zone.x + 10, ay: 385 });

  return (
    <div className={`garden-scroll-wrap${carrying ? ' carrying' : ''}`}>
      <div
        ref={box}
        className={`garden-scroll${drag.current?.moved ? ' dragging' : ''}`}
        style={{ ...paletteVars(season), '--g-sky1': veil.sky[0], '--g-sky2': veil.sky[1], '--sway': `${swayFor(weather)}deg` } as React.CSSProperties}
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest('button') || event.button !== 0) return;
          stopFly();
          drag.current = { id: event.pointerId, startX: event.clientX, camX: x, moved: false };
        }}
        onPointerMove={(event) => {
          const d = drag.current;
          if (!d?.moved && hill && leaves.length > 0 && hill.x + hill.width > x && hill.x < x + artW) {
            const rect = event.currentTarget.getBoundingClientRect();
            const hit = nearestLeaf(
              leaves,
              x + (event.clientX - rect.left) / scale - hill.x,
              viewY + (event.clientY - rect.top) / scale,
              Math.min(14, 8 / scale),
            );
            if (hit?.leaf.kanjiId !== leafHover?.leaf.kanjiId) {
              setLeafHover(hit);
              onGlow(hit?.leaf.kanjiId ?? null);
            }
          }
          if (!d || d.id !== event.pointerId) return;
          if (!d.moved && Math.abs(event.clientX - d.startX) > 4) {
            d.moved = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          if (d.moved) setCamera({ x: d.camX - (event.clientX - d.startX) / scale, zoom: camera.zoom });
        }}
        onPointerUp={() => {
          // A drag ends with a click on the container: that is not a click on a leaf.
          dragged.current = !!drag.current?.moved;
          drag.current = null;
          setTimeout(() => (dragged.current = false), 0);
        }}
        onPointerCancel={() => (drag.current = null)}
        onPointerLeave={() => {
          if (leafHover) {
            setLeafHover(null);
            onGlow(null);
          }
        }}
        onClick={(event) => {
          if (leafHover && !dragged.current && !(event.target as HTMLElement).closest('button')) onSelect(leafHover.leaf.kanjiId, event.shiftKey || event.ctrlKey || event.metaKey);
        }}
      >
        {w > 0 && (
          <svg
            width={w}
            height={h}
            viewBox={`${x} ${viewY} ${artW} ${artH}`}
            role="group"
            aria-label="The garden"
            style={{ display: 'block' }}
          >
            <SceneDefs />
            <PlantDefs />
            <TamaDefs />
            <Backdrop width={layout.width} sceneWidth={layout.sceneWidth} zones={layout.zones} stars={veil.stars ? { x0: x - 40, x1: x + artW + 40 } : null} />
            <GroundDetail x0={x} x1={x + artW} width={layout.width} />
            {zonesInView.map((zone) => (
              <g key={zone.id} transform={zone.kind === 'bed' || zone.kind === 'veranda' ? undefined : `translate(${zone.x},0)`}>
                {zone.kind === 'veranda' && (
                  <Veranda
                    seeds={seeds}
                    gifts={gifts}
                    occupant={tamaScene.basketFigure}
                    awayNote={tamaScene.awayNote}
                    basket={basketId}
                  />
                )}
                {zone.kind === 'bed' && <Plot zone={zone} />}
                {zone.kind === 'pond' && <Pond season={season} koi={koi} active rain={weather === 'rain'} shopKoi={pondKoi} onClack={audio.clack} />}
                {zone.kind === 'hill' && <Hill season={season} gifts={gifts} ids={treeIds} glowId={glowId} newLeaves={changes.graduated} />}
                {zone.kind === 'gate' && <Gate />}
              </g>
            ))}
            <RoadScene
              road={layout.road}
              x0={x}
              x1={x + artW}
              legs={legs}
              away={away}
              dayFraction={minutes / 1440}
              gifts={gifts}
              hovered={roadHover}
              onHover={setRoadHover}
              onOpen={onStation}
              onTama={onTama}
            />
            {visible.map((placed) => {
              const { plant } = placed;
              const stage = stageForBox(plant.box);
              const selected = plant.kanjiId === selectedId;
              return (
                <g
                  key={plant.kanjiId}
                  transform={`translate(${placed.x},${placed.y}) scale(${placed.scale})`}
                  className="garden-plant"
                  onPointerEnter={() => setHover(placed)}
                  onPointerLeave={() => setHover((current) => (current === placed ? null : current))}
                  onClick={(e) => onSelect(plant.kanjiId, e.shiftKey || e.ctrlKey || e.metaKey)}
                  onDoubleClick={() => onOpen(plant.literal)}
                >
                  {selected && <ellipse cy={3} rx={22} ry={6} className="garden-ring" />}
                  {picked.has(plant.kanjiId) && <ellipse cy={3} rx={26} ry={8} className="garden-ring picked" />}
                  {plant.thirsty && <use href="#p-dry" />}
                  <g opacity={plant.thirsty ? 0.6 : 1} transform={plant.thirsty ? 'rotate(9)' : undefined}>
                    <g className={changeClass(plant.kanjiId)}>
                    <g className="garden-sway" style={{ animationDelay: `${-((plant.kanjiId % 50) / 10)}s` }}>
                      {stage === 'flower' || stage === 'tree' ? (
                        <>
                          <use href="#p-flower-stem" />
                          <use href={`#flower-${season}`} y={-53} />
                        </>
                      ) : (
                        <use href={`#p-${stage}`} />
                      )}
                    </g>
                    </g>
                  </g>
                  {plant.thirsty && <use href="#p-drop" className="garden-drop-bob" />}
                  {plant.tricky && <use href="#p-stake" />}
                  <rect x={-16} y={-62} width={32} height={86} fill="transparent" />
                </g>
              );
            })}
            {stall && stall.x > x - 120 && stall.x < x + artW + 120 && (
              <g transform={`translate(${stall.x},${stall.y})`}>
                <Stall night={time === 'night'} fresh={freshStock} />
              </g>
            )}
            {placedInView.map(({ item, slot }) => (
              <g
                key={slot.id}
                transform={`translate(${slot.x},${slot.y})`}
                className={`garden-placed${['irises', 'susuki'].includes(item.id) ? ' garden-sway' : ''}`}
                onClick={(event) => {
                  event.stopPropagation();
                  useArranging.getState().start(item.id);
                }}
              >
                <GardenItem id={item.id} season={season} />
                <rect {...hitBox(item.id)} fill="transparent" />
              </g>
            ))}
            {ghost && trying && (
              <g transform={`translate(${ghost.x},${ghost.y})`} pointerEvents="none">
                <ellipse rx={itemWidth(trying.id) / 2 + 6} ry={8} className="garden-ghost-ring" />
                <g opacity={0.6}>
                  <GardenItem id={trying.id} season={season} />
                </g>
              </g>
            )}
            {tamaScene.freeFigures}
            {weather === 'rain' && <Puddles x0={x} x1={x + artW} />}
            <rect x={x} y={viewY} width={artW} height={artH} fill={veil.colour} opacity={veil.opacity} pointerEvents="none" />
            {veil.stars && <Moon x={x + artW * 0.82} />}
            {/* Lights burn over the dark wash: the lit shoji, the paper lantern and the stone lantern. */}
            {veil.windows > 0 && x < 340 && <LitWindows amount={veil.windows} />}
            {veil.windows > 0 && <HouseLights width={layout.width} amount={veil.windows} x0={x} x1={x + artW} />}
            {veil.glow > 0 && x < 340 && gifts.has('chochin') && <Glow x={66} y={124} r={38} amount={veil.glow} />}
            {veil.glow > 0 &&
              nightLights.map(({ slot }) => <Glow key={slot.id} x={slot.x} y={slot.y - 26} r={20} amount={veil.glow} />)}
            {veil.glow > 0 && hill && gifts.has('toro') && (
              <g transform={`translate(${hill.x},0)`}>
                <Glow x={56} y={536} r={22} amount={veil.glow} />
              </g>
            )}
            {time === 'night' && season === 'summer' && <Fireflies x0={x} x1={x + artW} />}
          </svg>
        )}

        {w > 0 && (
          <>
            {zonesInView
              .filter((z) => z.kind === 'bed' || (z.kind === 'hill' && treeSign))
              .map((zone) => {
                const sign = zone.kind === 'bed' ? plotSign(zone) : { text: `${treeSign!.glyph} · ${treeSign!.count}`, ax: zone.x + 328, ay: 536 };
                const style = { left: sx(sign.ax), top: sy(sign.ay), fontSize: Math.max(7, 12 * scale) };
                // The tree's sign is a button: it opens the grove pane.
                return zone.kind === 'hill' ? (
                  <button key={zone.id} lang="ja" className="garden-sign garden-sign-btn" style={style} onClick={onGrove} title="Every kanji in the tree">
                    {sign.text}
                  </button>
                ) : (
                  <span key={zone.id} lang="ja" className="garden-sign" style={style}>
                    {sign.text}
                  </span>
                );
              })}
            {showLabels &&
              visible.map((placed) => {
                const { plant } = placed;
                const s = placed.scale * scale;
                return (
                  <button
                    key={plant.kanjiId}
                    lang="ja"
                    className={`garden-label${plant.kanjiId === selectedId ? ' selected' : ''}${picked.has(plant.kanjiId) ? ' picked' : ''}`}
                    style={{ left: sx(placed.x), top: sy(placed.y + 5 * placed.scale), width: 20 * s, height: 18 * s, fontSize: 13.5 * s }}
                    aria-label={`${plant.literal}, ${stageForBox(plant.box)}${plant.thirsty ? ', thirsty' : ''}`}
                    aria-pressed={plant.kanjiId === selectedId}
                    onClick={(e) => onSelect(plant.kanjiId, e.shiftKey || e.ctrlKey || e.metaKey)}
                    onDoubleClick={() => onOpen(plant.literal)}
                    onFocus={() => focusPlant(placed)}
                    onPointerEnter={() => setHover(placed)}
                    onPointerLeave={() => setHover((current) => (current === placed ? null : current))}
                  >
                    {plant.literal}
                  </button>
                );
              })}
            {hover && (
              <div className="garden-tip" style={{ left: sx(hover.x), top: sy(hover.y - 66 * hover.scale) }} role="tooltip">
                <span lang="ja" className="garden-tip-kanji">
                  {hover.plant.literal}
                </span>
                {tooltipParts(hover.plant).map((part) => (
                  <span key={part.text} className={part.tone ? `garden-tip-${part.tone}` : undefined}>
                    {' · '}
                    {part.text}
                  </span>
                ))}
              </div>
            )}
            {roadHover !== null && (
              <div className="garden-tip" style={{ left: sx(stationX(layout.road, roadHover)), top: sy(roadY(stationX(layout.road, roadHover)) - 200) }} role="tooltip">
                <span lang="ja" className="garden-tip-kanji">
                  {TOKAIDO[roadHover].name}
                </span>{' '}
                <span lang="ja">({TOKAIDO[roadHover].reading})</span> · {TOKAIDO[roadHover].printTitleEnglish}
                {roadHover <= legs ? (reachedOn(studyDays, roadHover) ? ` · ${reachedOn(studyDays, roadHover)}` : '') : ' · not reached yet'}
              </div>
            )}
            {stall && stall.x > x - 120 && stall.x < x + artW + 120 && (
              <button
                className="garden-stall-hit"
                style={{ left: sx(stall.x - 46), top: sy(stall.y - 72), width: 108 * scale, height: 78 * scale }}
                aria-label={`The shop, 土産屋${coins ? `, ${coins.balance} 文` : ''}`}
                title={`土産屋 · the shop${coins ? ` · ${coins.balance.toLocaleString('en')} 文` : ''}`}
                onClick={() => openShop()}
              />
            )}
            {arrangingItem &&
              fittingSlots(arrangingItem, slots)
                .filter((slot) => slot.x > x - 60 && slot.x < x + artW + 60)
                .map((slot) => {
                  const taken = shop.placements[slot.id];
                  return (
                    <button
                      key={slot.id}
                      className={`garden-slot${taken && taken !== arrangingItem.id ? ' taken' : ''}${taken === arrangingItem.id ? ' here' : ''}`}
                      style={{ left: sx(slot.x), top: sy(slot.y - (slot.kind === 'eave' ? -24 : 10)), width: 56 * scale, height: 36 * scale }}
                      aria-label={`Put ${arrangingItem.english} here: ${slot.label}${taken && taken !== arrangingItem.id ? ' (swaps what is there)' : ''}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        useShop.getState().place(slot.id, arrangingItem.id);
                        useArranging.getState().end();
                      }}
                    />
                  );
                })}
            {ghost && trying && (
              <div className="garden-tip garden-trying" style={{ left: sx(ghost.x), top: sy(ghost.y - 84) }} role="status">
                <span lang="ja">試し</span> · trying
              </div>
            )}
            {arrangingItem && (
              <div className="garden-arranging" role="status">
                <span>
                  Placing <span lang="ja">{arrangingItem.name}</span>: pick a glowing spot
                </span>
                {Object.values(shop.placements).includes(arrangingItem.id) && (
                  <button
                    className="link"
                    onClick={() => {
                      const slotId = Object.keys(shop.placements).find((id) => shop.placements[id] === arrangingItem.id);
                      if (slotId) useShop.getState().putAway(slotId);
                      useArranging.getState().end();
                    }}
                  >
                    Put away
                  </button>
                )}
                <button className="link" onClick={() => useArranging.getState().end()}>
                  Done <kbd>Esc</kbd>
                </button>
              </div>
            )}
            {leafHover && hill && (
              <div className="garden-leaf-tip" style={{ left: sx(hill.x + leafHover.x), top: sy(leafHover.y - 6) }} aria-hidden="true">
                <span lang="ja">{String.fromCodePoint(leafHover.leaf.kanjiId)}</span>
              </div>
            )}
            {tamaScene.bubble && (
              <div
                className="garden-bubble"
                style={{ left: Math.min(Math.max(sx(tamaScene.bubble.x), 150), Math.max(150, w - 150)), top: Math.max(sy(tamaScene.bubble.y), 40) }}
                role="status"
              >
                <span lang="ja">{tamaScene.bubble.note.ja}</span> {tamaScene.bubble.note.en}
              </div>
            )}
            {layout.plants.length === 0 && (
              <a className="garden-hint" href="#/kanji" style={{ left: sx(layout.zones[1].x + 40), top: sy(430) }}>
                Start a kanji to plant it
              </a>
            )}
            <div className="garden-zoom" aria-label="Zoom">
              <button onClick={() => zoomBy(-1)} disabled={camera.zoom === 'overview'} aria-label="Zoom out" title="Zoom out (-)">
                −
              </button>
              <span className="muted">{camera.zoom}</span>
              <button onClick={() => zoomBy(1)} disabled={camera.zoom === 'close'} aria-label="Zoom in" title="Zoom in (+)">
                +
              </button>
            </div>
          </>
        )}
        {w > 0 && <ParticleLayer season={season} weather={weather} width={w} height={h} />}
        <div className="garden-grain" aria-hidden="true" />
      </div>
      {w > 0 && (
        <ZoneBar
          zones={layout.zones}
          sceneW={layout.width}
          viewX={x}
          viewW={artW}
          onGoTo={(zone) => flyTo(centerOn(zone.x + zone.width / 2, layout.sceneWidth, artW))}
          onPan={(artX) => setCamera({ x: clampCamera(artX, layout.sceneWidth, artW), zoom: camera.zoom })}
        />
      )}
    </div>
  );
}
