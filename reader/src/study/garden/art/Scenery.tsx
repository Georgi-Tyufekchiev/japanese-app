import type { ReactNode } from 'react';

import type { Gift } from '@/utils/garden';

import { fill, ink, stroke } from '../palette';
import type { Zone } from '../layout';
import { Noren, VerandaGifts } from './Gifts';
import { BasketNote } from './Tama';

/** Ported from docs/pc-garden-art/scene.dc.html; coordinates are the art's, 600 tall, ground at y = 336. */
const GROUND_Y = 336;

/** A small seeded generator so grass and stones look the same every time. */
function rng(seed: number) {
  let s = (seed * 2654435761) % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

export function SceneDefs() {
  return (
    <defs>
      <linearGradient id="g-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style={{ stopColor: 'var(--g-sky1)' }} />
        <stop offset="1" style={{ stopColor: 'var(--g-sky2)' }} />
      </linearGradient>
      <filter id="g-wobble" x="-2%" y="-2%" width="104%" height="104%">
        <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="7" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <filter id="g-soft" x="-10%" y="-30%" width="120%" height="160%">
        <feGaussianBlur stdDeviation="2.4" />
      </filter>
      <pattern id="g-lattice" width="15" height="22" patternUnits="userSpaceOnUse">
        <path d="M15,0 L15,22 M0,22 L15,22" style={stroke('deckLine', 1)} />
      </pattern>
      <pattern id="g-shibori" width="9" height="9" patternUnits="userSpaceOnUse">
        <circle cx="4.5" cy="4.5" r="1.4" style={{ fill: '#F4EFE6', opacity: 0.85 }} />
      </pattern>
    </defs>
  );
}

/** Sky, far hills, Fuji beside the gate, the ground and the mist bands between zones. */
export function Backdrop({ width, zones }: { width: number; zones: Zone[] }) {
  const ridge = (base: number, amp: number, step: number, phase: number) => {
    let d = `M0,${GROUND_Y + 2}`;
    for (let x = 0; x <= width + step; x += step) d += ` L${x},${base - amp * Math.sin(x / 170 + phase) - amp * 0.5 * Math.sin(x / 63 + phase * 2)}`;
    return `${d} L${width + step},${GROUND_Y + 2} Z`;
  };
  const gate = zones[zones.length - 1];
  const fx = gate.x + gate.width - 40;
  return (
    <g>
      <rect x={-2000} y={-3000} width={width + 4000} height={3000 + GROUND_Y} style={{ fill: 'url(#g-sky)' }} />
      <g filter="url(#g-soft)">
        <path d={ridge(290, 18, 40, 0)} style={{ ...fill('far'), opacity: 0.5 }} />
        <path d={ridge(310, 12, 40, 2)} style={{ ...fill('far'), opacity: 0.4 }} />
        <path d={`M${fx - 120},${GROUND_Y - 36} L${fx - 40},${GROUND_Y - 112} L${fx - 20},${GROUND_Y - 114} L${fx + 70},${GROUND_Y - 36} Z`} style={{ ...fill('fuji'), opacity: 0.5 }} />
        <path d={`M${fx - 62},${GROUND_Y - 90} L${fx - 40},${GROUND_Y - 112} L${fx - 20},${GROUND_Y - 114} L${fx - 2},${GROUND_Y - 90} C${fx - 12},${GROUND_Y - 96} ${fx - 20},${GROUND_Y - 86} ${fx - 30},${GROUND_Y - 94} C${fx - 40},${GROUND_Y - 86} ${fx - 52},${GROUND_Y - 96} ${fx - 62},${GROUND_Y - 90} Z`} style={{ fill: '#FFF', opacity: 0.7 }} />
      </g>
      <rect x={-2000} y={GROUND_Y} width={width + 4000} height={1200} style={fill('ground')} />
      <g filter="url(#g-soft)" style={{ opacity: 0.7 }}>
        {zones.slice(1).map((z, i) => (
          <path key={z.id} d={`M${z.x - 70},${262 + (i % 3) * 8} C${z.x - 20},254 ${z.x + 90},254 ${z.x + 140},262 C${z.x + 150},270 ${z.x + 150},276 ${z.x + 140},282 C${z.x + 90},290 ${z.x - 20},290 ${z.x - 70},282 Z`} style={fill('mist')} />
        ))}
      </g>
    </g>
  );
}

/** The bamboo fence along the back and the grass tufts and stepping stones along the front, only where `x0..x1` is seen. */
export function GroundDetail({ x0, x1, width }: { x0: number; x1: number; width: number }) {
  const first = Math.max(0, Math.floor((x0 - 40) / 78));
  const posts: number[] = [];
  for (let i = first; i * 78 + 306 <= Math.min(x1 + 40, width - 120); i++) posts.push(306 + i * 78);
  const blocks: number[] = [];
  for (let b = Math.max(0, Math.floor(x0 / 200) - 1); b * 200 <= x1; b++) blocks.push(b);
  const stones: number[] = [];
  for (let i = Math.max(0, Math.floor((x0 - 40) / 62)); i * 62 + 352 <= Math.min(x1 + 40, width - 150); i++) stones.push(i);
  return (
    <g>
      {posts.length > 0 && (
        <g>
          <path d={`M${posts[0]},312 L${posts[posts.length - 1] + 5},312 M${posts[0]},328 L${posts[posts.length - 1] + 5},328`} style={stroke('bamboo', 3.2)} />
          {posts.map((x) => (
            <rect key={x} x={x} y={298} width={5} height={44} style={{ ...fill('bamboo'), ...ink(0.9) }} />
          ))}
        </g>
      )}
      {blocks.map((b) => {
        const r = rng(b + 11);
        return (
          <g key={b} style={stroke('grass', 1.1)}>
            {Array.from({ length: 6 }, (_, i) => {
              const x = b * 200 + r() * 200;
              const y = i < 4 ? 512 + r() * 84 : 350 + r() * 46;
              return <path key={i} d={`M${x},${y} l-3,-7 M${x},${y} l0,-9 M${x},${y} l3,-7`} />;
            })}
          </g>
        );
      })}
      {stones.map((i) => (
        <g key={i}>
          <ellipse cx={352 + i * 62} cy={558 + (i % 2 ? -5 : 5)} rx={17} ry={6.5} style={{ ...fill('stone'), ...ink(0.9) }} />
          <ellipse cx={352 + i * 62} cy={556 + (i % 2 ? -5 : 5)} rx={10.5} ry={2.9} style={fill('stoneTop')} />
        </g>
      ))}
    </g>
  );
}

/**
 * The house's edge: roof, shoji, deck, the gifts Tama has brought home, the basket (with Tama in it, or the folded note
 * while Tama is on the road), the well and the watering can.
 */
export function Veranda({
  seeds,
  gifts,
  occupant,
  awayNote,
}: {
  seeds: number;
  gifts: ReadonlySet<Gift>;
  occupant: ReactNode;
  awayNote: boolean;
}) {
  return (
    <g>
      <g filter="url(#g-wobble)">
        <path d="M-10,40 L322,40 L304,76 L-10,76 Z" style={{ ...fill('roof'), ...ink() }} />
        <path d="M-10,58 L312,58" style={{ ...stroke('roofLine', 16), strokeDasharray: '2 10' }} />
        {[30, 232].map((x) => (
          <rect key={x} x={x} y={76} width={10} height={316} style={{ ...fill('wood'), ...ink() }} />
        ))}
        <rect x={30} y={80} width={212} height={10} style={{ ...fill('wood'), ...ink() }} />
        {[40, 180].map((x, i) => (
          <g key={x}>
            <rect x={x} y={90} width={i ? 52 : 60} height={266} style={fill('shoji')} />
            <rect x={x} y={90} width={i ? 52 : 60} height={266} fill="url(#g-lattice)" />
          </g>
        ))}
        <rect x={100} y={90} width={80} height={266} style={fill('room')} />
        <rect x={30} y={356} width={212} height={6} style={fill('wood')} />
        <rect x={0} y={360} width={304} height={28} style={{ ...fill('deck'), ...ink() }} />
        <path d="M0,367 L304,367 M0,374 L304,374 M0,381 L304,381" style={stroke('deckLine', 0.8)} />
        <rect x={0} y={388} width={304} height={8} style={fill('deckLine')} />
        <rect x={0} y={396} width={300} height={12} style={{ fill: '#2E2720', opacity: 0.4 }} />
        <VerandaGifts gifts={gifts} />
        <g transform="translate(292,452)">
          <ellipse rx={21} ry={9} style={{ ...fill('stone'), ...ink(1) }} />
          <ellipse cy={-2} rx={14} ry={5} style={fill('water')} />
          <path d="M30,-34 L6,-14" style={stroke('bamboo', 4)} />
        </g>
        <g transform="translate(264,482)">
          <path d="M-12,0 L-10,-16 L10,-16 L12,0 Z" style={{ ...fill('copper'), ...ink(1) }} />
          <path d="M10,-12 L24,-24" style={stroke('copper', 3)} />
          <path d="M-8,-16 C-6,-28 6,-28 8,-16" style={stroke('ink', 1.4)} />
        </g>
      </g>
      {gifts.has('noren') && <Noren />}
      {/* Tama's basket: whoever is inside is drawn between the back and the front of the weave. */}
      <g transform="translate(200,342)">
        <ellipse rx={38} ry={11} style={{ ...fill('basketIn'), ...ink() }} />
        <ellipse cy={3} rx={31} ry={7} style={fill('cushion')} />
        {awayNote && (
          <g transform="translate(2,4)">
            <BasketNote />
          </g>
        )}
        {occupant && <g transform="translate(2,8)">{occupant}</g>}
        <path d="M-38,0 C-36,20 -24,30 0,30 C24,30 36,20 38,0 C30,8 -30,8 -38,0 Z" style={{ ...fill('basket'), ...ink() }} />
        <path d="M-34,10 C-20,16 20,16 34,10 M-30,19 C-16,24 16,24 30,19" style={stroke('basketWeave', 1.4)} />
        <path d="M-38,0 C-30,8 30,8 38,0" style={stroke('basketRim', 3.6)} />
      </g>
      {/* Today's new kanji wait as seeds in a small tray by the veranda. */}
      {seeds > 0 && (
        <g transform="translate(250,470)">
          <path d="M-8,0 L58,0 L52,12 L-2,12 Z" style={{ ...fill('wood'), ...ink(1) }} />
          {Array.from({ length: Math.min(seeds, 6) }, (_, i) => (
            <use key={i} href="#p-seed" x={i * 10 + 2} y={-1} />
          ))}
        </g>
      )}
    </g>
  );
}

/** A raked plot with its wooden edge and sign pole (the sign's text is HTML, over the drawing). */
export function Plot({ zone }: { zone: Zone }) {
  const { x, width } = zone;
  const inset = (y: number) => (20 * (502 - y)) / 98;
  const rake = [418, 432, 456, 472, 494];
  return (
    <g>
      <path d={`M${x + 20},404 L${x + width - 20},404 L${x + width},502 L${x},502 Z`} style={{ ...fill('earth'), ...ink(1.1) }} />
      <path d={rake.map((y) => `M${x + inset(y) + 2},${y} L${x + width - inset(y) - 2},${y}`).join(' ')} style={{ ...stroke('earthLine', 0.8), opacity: 0.7 }} />
      <rect x={x} y={502} width={width} height={7} style={{ ...fill('wood'), ...ink(1) }} />
      <path d={`M${x + 10},396 L${x + 10},432`} style={stroke('wood', 3)} />
      <rect x={x - 14} y={372} width={48} height={26} rx={2} style={{ ...fill('label'), ...ink(1) }} />
    </g>
  );
}

const PondPath = 'M30,470 C30,420 110,402 180,410 C260,418 302,450 286,490 C272,530 180,546 110,536 C52,528 30,506 30,470 Z';

export function Pond() {
  return (
    <g filter="url(#g-wobble)">
      <path d={PondPath} style={{ ...fill('water'), ...stroke('waterEdge', 2), fill: 'var(--g-water)' }} />
      <ellipse cx={162} cy={482} rx={18} ry={5} style={{ ...stroke('waterEdge', 1), opacity: 0.6 }} />
      <ellipse cx={162} cy={482} rx={32} ry={9} style={{ ...stroke('waterEdge', 1), opacity: 0.35 }} />
      <path d="M68,444 C90,438 110,438 130,442 M200,520 C220,518 240,512 256,504" style={{ stroke: '#FFF', opacity: 0.45, strokeWidth: 1.4, fill: 'none' }} />
      {[[35, 500, 14, 7], [75, 532, 16, 7], [278, 470, 14, 7], [200, 410, 12, 5]].map(([cx, cy, rx, ry]) => (
        <ellipse key={`${cx}${cy}`} cx={cx} cy={cy} rx={rx} ry={ry} style={{ ...fill('stone'), ...ink(0.9) }} />
      ))}
      <path d="M44,452 L44,430 M56,452 L56,432" style={stroke('wood', 2.4)} />
      <path d="M26,420 L66,438" style={stroke('bamboo', 6)} />
      <path d="M4,398 L30,416" style={stroke('bamboo', 4)} />
      <path d="M272,456 L268,420 M278,458 L280,416 M284,462 L292,426" style={stroke('stem', 1.4)} />
    </g>
  );
}

/** A low, wide moss mound with stones sunk at its foot; the kanji tree and yard come in a later step. */
export function Hill() {
  return (
    <g filter="url(#g-wobble)">
      <path d="M10,566 C40,526 90,500 160,494 C220,489 280,494 320,516 C340,528 350,548 354,566 C270,575 90,575 10,566 Z" style={{ ...fill('hill'), ...ink(1.1) }} />
      <path d="M50,540 C100,516 160,508 220,508 C270,510 310,524 332,542" style={{ ...stroke('grass', 1), opacity: 0.6, strokeDasharray: '1 7' }} />
      <path d="M70,556 C130,540 230,536 320,552" style={{ ...stroke('grass', 1), opacity: 0.5, strokeDasharray: '1 9' }} />
      <ellipse cx={26} cy={566} rx={18} ry={7} style={{ ...fill('stone'), ...ink(1) }} />
      <ellipse cx={340} cy={565} rx={15} ry={6} style={{ ...fill('stone'), ...ink(1) }} />
      <path d="M328,548 L328,570" style={stroke('wood', 3)} />
      <rect x={306} y={524} width={44} height={24} rx={2} style={{ ...fill('label'), ...ink(1) }} />
    </g>
  );
}

/** The gate, fully inside its zone, with the road leading away to the Tōkaidō. */
export function Gate() {
  return (
    <g filter="url(#g-wobble)">
      <path d="M10,600 C24,586 36,578 50,574 L86,574 C102,566 118,554 130,548 L190,548 L190,566 C170,572 160,584 156,600 Z" style={{ ...fill('road'), ...ink(0.8), opacity: 0.9 }} />
      <rect x={16} y={346} width={10} height={226} style={{ ...fill('wood'), ...ink() }} />
      <rect x={100} y={346} width={10} height={226} style={{ ...fill('wood'), ...ink() }} />
      <rect x={10} y={368} width={106} height={8} style={{ ...fill('wood'), ...ink() }} />
      <path d="M2,348 C34,336 86,336 120,348 L116,336 C86,324 36,324 6,336 Z" style={{ ...fill('roof'), ...ink() }} />
    </g>
  );
}
