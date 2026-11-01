import { useEffect, useRef, useState, type MouseEvent } from 'react';

import type { Season } from '@/utils/garden';

import { KOI_STYLES, MAX_KOI, drawKoi, koiWord, onWater, startKoi, stepKoi, type KoiState } from '../koi';
import { fill, ink, stroke } from '../palette';
import { PondRain } from './Life';

const PondPath = 'M30,470 C30,420 110,402 180,410 C260,418 302,450 286,490 C272,530 180,546 110,536 C52,528 30,506 30,470 Z';

const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Small seeded generator so floating petals and leaves lie the same way every time. */
function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Petals in spring and maple leaves in autumn, scattered over the water. */
function floating(season: Season) {
  const rand = rng(season === 'spring' ? 11 : 23);
  return Array.from({ length: 12 }, (_, i) => {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * 0.8;
    return { x: 160 + Math.cos(a) * 110 * d, y: 476 + Math.sin(a) * 46 * d, i, r: rand() * 180 };
  });
}

/** The koi bought in the shop (docs/pc-shop.md 4.1): swim with the earned ones, told apart on hover. */
export const SHOP_KOI: Record<string, { name: string; body: string; patch: string; head: string }> = {
  'koi-ogon': { name: '黄金', body: '#E8C265', patch: '#D9A441', head: '#D9A441' },
  'koi-tancho': { name: '丹頂', body: '#F4EFE6', patch: '#F4EFE6', head: '#C2493F' },
  'koi-asagi': { name: '浅黄', body: '#9FB1C4', patch: '#E39256', head: '#8B9DB2' },
};

const koiTransform = (k: KoiState) =>
  `translate(${k.x.toFixed(1)},${k.y.toFixed(1)}) rotate(${(((k.heading + Math.sin(k.phase) * 0.1) * 180) / Math.PI).toFixed(1)}) scale(1.2)`;

function KoiBody({ index, shop }: { index: number; shop?: string }) {
  const bought = shop ? SHOP_KOI[shop] : undefined;
  const style = bought ?? KOI_STYLES[index % KOI_STYLES.length];
  return (
    <g opacity={0.92}>
      <path d="M-13,0 L-20,-5 L-18,0 L-20,5 Z" style={{ fill: style.patch }} />
      <path d="M-13,0 C-7,-5.5 6,-5.5 12,0 C6,5.5 -7,5.5 -13,0 Z" style={{ ...(bought ? { fill: bought.body } : fill('fur')), ...ink(0.6) }} />
      <ellipse cx={(index % 3) - 1} cy={-0.5} rx={5} ry={3} style={{ fill: style.patch }} />
      <ellipse cx={8.5} cy={-1} rx={2.6} ry={2} style={{ fill: style.head }} />
    </g>
  );
}

/**
 * The pond (docs/pc-garden.md 3.4): water, stones, reeds, the bamboo fountain that tips every 20 seconds, the season's
 * floating things, and the koi (one per 100 known words). Click the water: ripples spread and the nearest koi swim
 * over. Koi move by `stepKoi` each frame while the pond is in view; with Reduce Motion they rest where they started.
 */
export function Pond({ season, koi, active, rain, shopKoi = [], onClack }: { season: Season; koi: number; active: boolean; rain: boolean; shopKoi?: string[]; onClack: () => void }) {
  // The earned koi first, then the bought ones (docs/pc-shop.md 4.1: they don't count toward the 12 earned).
  const earned = Math.min(koi, MAX_KOI);
  const count = earned + shopKoi.length;
  const root = useRef<SVGGElement>(null);
  const tip = useRef<SVGGElement>(null);
  const bodies = useRef<(SVGGElement | null)[]>([]);
  const fish = useRef<KoiState[]>([]);
  const [hover, setHover] = useState<number | null>(null);
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([]);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // The 鹿威し tips about every 20 seconds; the sound (if the learner turned it on) comes as the cup hits the stone.
  const tipper = useRef<SVGAnimateTransformElement>(null);
  const clack = useRef(onClack);
  clack.current = onClack;
  useEffect(() => {
    let id = 0;
    const tip = () => {
      tipper.current?.beginElement();
      id = window.setTimeout(() => clack.current(), 540);
    };
    const start = window.setTimeout(tip, 5000);
    const every = window.setInterval(tip, 20_000);
    return () => {
      clearTimeout(start);
      clearTimeout(id);
      clearInterval(every);
    };
  }, []);

  const draw = () => {
    fish.current.forEach((k, i) => bodies.current[i]?.setAttribute('transform', koiTransform(k)));
    const k = hover === null ? null : fish.current[hover];
    if (k && tip.current) tip.current.setAttribute('transform', `translate(${k.x.toFixed(1)},${(k.y - 16).toFixed(1)})`);
  };

  useEffect(() => {
    while (fish.current.length < count) fish.current.push(startKoi(fish.current.length));
    fish.current.length = count;
    draw();
    if (!active || count === 0 || reducedMotion()) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      for (const k of fish.current) stepKoi(k, dt, Math.random);
      draw();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // `draw` reads refs and `hover`; the loop restarts when either the count, the visibility or the hovered koi changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, active, hover]);

  const splash = (event: MouseEvent) => {
    const g = root.current;
    const svg = g?.ownerSVGElement;
    const m = g?.getScreenCTM();
    if (!g || !svg || !m) return;
    const p = svg.createSVGPoint();
    p.x = event.clientX;
    p.y = event.clientY;
    const at = p.matrixTransform(m.inverse());
    if (!onWater(at.x, at.y)) return;
    const id = Date.now() + Math.random();
    setRipples((now) => [...now, { id, x: at.x, y: at.y }]);
    timers.current.push(window.setTimeout(() => setRipples((now) => now.filter((r) => r.id !== id)), 2400));
    drawKoi(fish.current, at.x, at.y);
  };

  const bits = season === 'spring' || season === 'autumn' ? floating(season) : [];
  const lv = ['lv0', 'lv1', 'lv2'];
  return (
    <g ref={root} onClick={splash}>
      <g filter="url(#g-wobble)">
        <path d={PondPath} style={{ ...stroke('waterEdge', 2), fill: 'var(--g-water)' }} />
        {season === 'winter' && <path d={PondPath} style={{ stroke: '#FFFFFF', strokeWidth: 7, fill: 'none', opacity: 0.75 }} />}
        <ellipse cx={162} cy={482} rx={18} ry={5} style={{ ...stroke('waterEdge', 1), opacity: 0.6 }} />
        <ellipse cx={162} cy={482} rx={32} ry={9} style={{ ...stroke('waterEdge', 1), opacity: 0.35 }} />
        <path d="M68,444 C90,438 110,438 130,442 M200,520 C220,518 240,512 256,504" style={{ stroke: '#FFF', opacity: 0.45, strokeWidth: 1.4, fill: 'none' }} />
        {season === 'summer' &&
          [[100, 450, 13, 6], [240, 492, 11, 5], [204, 470, 9, 4]].map(([cx, cy, rx, ry]) => (
            <ellipse key={`${cx}${cy}`} cx={cx} cy={cy} rx={rx} ry={ry} style={{ ...fill('leaf'), ...ink(0.6) }} />
          ))}
        {season === 'summer' && (
          <g transform="translate(220,470)">
            <ellipse cy={4} rx={7} ry={3} style={fill('leaf')} />
            <path d="M0,0 C-6,-4 -7,-10 -3,-12 C-1,-8 1,-8 3,-12 C7,-10 6,-4 0,0 Z" style={{ fill: '#EDB8C2', ...ink(0.6) }} />
          </g>
        )}
        {bits.map((b) => (
          <ellipse
            key={b.i}
            cx={b.x}
            cy={b.y}
            rx={season === 'spring' ? 2.4 : 3.4}
            ry={season === 'spring' ? 1.6 : 2}
            transform={`rotate(${b.r} ${b.x} ${b.y})`}
            style={season === 'spring' ? fill('flower') : fill(lv[b.i % 3])}
          />
        ))}
        {[[35, 500, 14, 7], [75, 532, 16, 7], [278, 470, 14, 7], [200, 410, 12, 5]].map(([cx, cy, rx, ry]) => (
          <ellipse key={`${cx}${cy}`} cx={cx} cy={cy} rx={rx} ry={ry} style={{ ...fill('stone'), ...ink(0.9) }} />
        ))}
        <path d="M44,452 L44,430 M56,452 L56,432" style={stroke('wood', 2.4)} />
        <path d="M4,398 L30,416" style={stroke('bamboo', 4)} />
        <path d="M272,456 L268,420 M278,458 L280,416 M284,462 L292,426" style={stroke('stem', 1.4)} />
      </g>
      {/* The 鹿威し: the bamboo cup fills, tips and clacks about every 20 seconds (a still pipe with Reduce Motion). */}
      <path d="M26,420 L66,438" style={stroke('bamboo', 6)}>
        {!reducedMotion() && (
          <animateTransform ref={tipper} attributeName="transform" type="rotate" values="0 26 420;-15 26 420;0 26 420" keyTimes="0;0.45;1" dur="1.2s" begin="indefinite" />
        )}
      </path>
      <g>
        {Array.from({ length: count }, (_, i) => (
          <g
            key={i}
            ref={(el) => {
              bodies.current[i] = el;
            }}
            transform={koiTransform(startKoi(i))}
            className="garden-koi"
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover((now) => (now === i ? null : now))}
          >
            <KoiBody index={i} shop={i >= earned ? shopKoi[i - earned] : undefined} />
            <ellipse rx={16} ry={9} fill="transparent" />
          </g>
        ))}
      </g>
      {rain && <PondRain />}
      {ripples.map((r) => (
        <g key={r.id} transform={`translate(${r.x},${r.y})`} pointerEvents="none">
          <ellipse rx={6} ry={2} className="garden-ripple" />
          <ellipse rx={6} ry={2} className="garden-ripple second" />
        </g>
      ))}
      {hover !== null && (
        <g ref={tip} pointerEvents="none">
          <rect x={-70} y={-13} width={140} height={20} rx={7} style={{ ...fill('card'), ...ink(0.8) }} />
          <text y={1} textAnchor="middle" style={{ ...fill('ink'), fontSize: 11 }}>
            {hover >= earned ? `${SHOP_KOI[shopKoi[hover - earned]]?.name ?? ''} · from the shop` : `Your ${koiWord(hover)}th known word ✓`}
          </text>
        </g>
      )}
    </g>
  );
}
