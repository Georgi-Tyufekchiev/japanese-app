import { TOKAIDO } from '@/utils/tokaido';
import type { Gift } from '@/utils/garden';
import { giftAt } from '@/utils/garden';
import { TOTAL_LEGS } from '@/utils/roads';

import { printUrl } from '../prints';
import { COAST, FUJI, roadY, stationX, stationsInView, tamaRoadX, type RoadSpan } from '../roadLayout';
import { fill, ink, stroke } from '../palette';
import { TamaFigure } from './Tama';

const GROUND_Y = 336;

/** A band along the road between x0 and x1, as one closed path. */
function band(x0: number, x1: number, half: number): string {
  const xs: number[] = [];
  for (let x = Math.floor(x0 / 40) * 40; x <= x1 + 40; x += 40) xs.push(x);
  const top = xs.map((x, i) => `${i === 0 ? 'M' : 'L'}${x},${(roadY(x) - half).toFixed(1)}`).join(' ');
  const bottom = [...xs].reverse().map((x) => `L${x},${(roadY(x) + half).toFixed(1)}`).join(' ');
  return `${top} ${bottom} Z`;
}

/** A small inn: a wall, a tiled roof and a noren, beside the post. */
function Inn({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <rect x={-34} y={-38} width={68} height={38} style={{ ...fill('shoji'), ...ink(1) }} />
      <rect x={-22} y={-26} width={22} height={26} style={{ ...fill('room'), ...ink(0.8) }} />
      <path d="M-22,-26 L0,-26 M-22,-22 L0,-22" style={stroke('cloth', 5)} />
      <path d="M-42,-38 L-14,-58 L14,-58 L42,-38 Z" style={{ ...fill('roof'), ...ink(1.1) }} />
      <path d="M-30,-42 L30,-42" style={{ ...stroke('roofLine', 3), strokeDasharray: '2 5' }} />
    </g>
  );
}

function Paw({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x},${y})`} style={{ fill: 'var(--amber)', opacity: 0.9 }} pointerEvents="none">
      <ellipse cy={3} rx={5.5} ry={4.4} />
      <ellipse cx={-6.5} cy={-3} rx={2.2} ry={2.8} />
      <ellipse cx={-2.2} cy={-6.5} rx={2.2} ry={2.8} />
      <ellipse cx={2.2} cy={-6.5} rx={2.2} ry={2.8} />
      <ellipse cx={6.5} cy={-3} rx={2.2} ry={2.8} />
    </g>
  );
}

/**
 * The Tōkaidō beyond the gate (docs/pc-garden.md 4.2): one road to 京都, inked where Tama has been and faint ahead, the sea
 * along the coast, Fuji behind stations 10–20, an inn and a post at each station with the Hiroshige print hanging on it
 * (an empty frame until Tama arrives). Away, Tama walks between stations through the day; otherwise a pawprint marks where
 * the journey stands. Only what is in view is drawn.
 */
export function RoadScene({
  road,
  x0,
  x1,
  legs,
  away,
  dayFraction,
  gifts,
  hovered,
  onHover,
  onOpen,
  onTama,
}: {
  road: RoadSpan;
  x0: number;
  x1: number;
  legs: number;
  away: boolean;
  dayFraction: number;
  gifts: ReadonlySet<Gift>;
  hovered: number | null;
  onHover: (station: number | null) => void;
  onOpen: (station: number) => void;
  onTama: () => void;
}) {
  if (x1 < road.x - 200 || x0 > road.x + road.width + 200) return null;
  const here = stationX(road, Math.min(legs, TOTAL_LEGS));
  const from = Math.max(road.x - 120, x0 - 60);
  const to = Math.min(road.x + road.width, x1 + 60);
  const walked = Math.max(from, Math.min(to, here));
  const seaFrom = stationX(road, COAST.from) - 140;
  const seaTo = stationX(road, COAST.to) + 140;
  const fuji = stationX(road, (FUJI.from + FUJI.to) / 2);
  const inView = stationsInView(road, x0, x1);
  const tamaX = tamaRoadX(road, legs, away, dayFraction);
  return (
    <g>
      {fuji + 420 > x0 && fuji - 420 < x1 && (
        <g filter="url(#g-soft)" pointerEvents="none">
          <path d={`M${fuji - 420},${GROUND_Y} L${fuji - 70},${GROUND_Y - 250} L${fuji + 70},${GROUND_Y - 250} L${fuji + 420},${GROUND_Y} Z`} style={{ ...fill('fuji'), opacity: 0.55 }} />
          <path d={`M${fuji - 128},${GROUND_Y - 190} L${fuji - 70},${GROUND_Y - 250} L${fuji + 70},${GROUND_Y - 250} L${fuji + 128},${GROUND_Y - 190} C${fuji + 90},${GROUND_Y - 206} ${fuji + 60},${GROUND_Y - 176} ${fuji + 30},${GROUND_Y - 200} C${fuji},${GROUND_Y - 170} ${fuji - 40},${GROUND_Y - 206} ${fuji - 128},${GROUND_Y - 190} Z`} style={{ fill: '#FFF', opacity: 0.75 }} />
        </g>
      )}
      {seaTo > x0 && seaFrom < x1 && (
        <g pointerEvents="none">
          <rect x={Math.max(seaFrom, x0 - 40)} y={GROUND_Y - 34} width={Math.min(seaTo, x1 + 40) - Math.max(seaFrom, x0 - 40)} height={44} style={{ ...fill('water'), opacity: 0.9 }} />
          {Array.from({ length: Math.ceil((Math.min(seaTo, x1 + 40) - Math.max(seaFrom, x0 - 40)) / 70) }, (_, i) => {
            const wx = Math.max(seaFrom, x0 - 40) + i * 70 + (i % 3) * 14;
            return <path key={i} d={`M${wx},${GROUND_Y - 24 + (i % 4) * 8} q8,-5 16,0 q8,5 16,0`} style={{ stroke: '#fff', strokeWidth: 1.2, fill: 'none', opacity: 0.6 }} />;
          })}
          {[0.12, 0.37, 0.62, 0.86].map((k) => {
            const sx = seaFrom + (seaTo - seaFrom) * k;
            return sx > x0 - 30 && sx < x1 + 30 ? (
              <g key={k} transform={`translate(${sx},${GROUND_Y - 24})`}>
                <path d="M0,0 L0,-20 L14,-4 Z" style={{ fill: '#FBF6EA', ...ink(0.7) }} />
                <path d="M-8,0 L16,0 L12,5 L-5,5 Z" style={{ ...fill('wood'), ...ink(0.7) }} />
              </g>
            ) : null;
          })}
        </g>
      )}
      {/* The road: inked up to where the journey stands, faint ahead. */}
      <path d={band(from, to, 17)} style={{ ...fill('road'), ...ink(0.8), opacity: 0.35 }} />
      {walked > from && <path d={band(from, walked, 17)} style={{ ...fill('road'), ...ink(0.9), opacity: 0.95 }} />}
      {walked > from && <path d={band(from, walked, 1)} style={{ ...stroke('earthLine', 1), strokeDasharray: '3 9', opacity: 0.8 }} />}
      {inView.map((i) => {
        const station = TOKAIDO[i];
        const X = stationX(road, i);
        const reached = i <= legs;
        const url = reached ? printUrl(i) : null;
        const gift = giftAt('tokaido', i);
        const lit = hovered === i;
        return (
          <g key={i}>
            <Inn x={X - 96} y={roadY(X) - 24} />
            <path d={`M${X},${roadY(X) - 12} L${X},${roadY(X) - 182}`} style={stroke('wood', 7)} />
            <rect x={X - 52} y={roadY(X) - 190} width={104} height={7} style={{ ...fill('wood'), ...ink(0.9) }} />
            <path d={`M${X - 40},${roadY(X) - 183} L${X - 40},${roadY(X) - 168} M${X + 40},${roadY(X) - 183} L${X + 40},${roadY(X) - 168}`} style={stroke('ink', 1)} />
            <rect x={X - 46} y={roadY(X) - 168} width={92} height={64} rx={2} style={{ ...fill('card'), ...ink(1.2) }} />
            {url ? (
              <image href={url} x={X - 42} y={roadY(X) - 164} width={84} height={56} preserveAspectRatio="xMidYMid slice" />
            ) : (
              <rect x={X - 42} y={roadY(X) - 164} width={84} height={56} style={{ ...fill('shoji'), opacity: 0.8 }} />
            )}
            {lit && <rect x={X - 48} y={roadY(X) - 170} width={96} height={68} rx={3} className="garden-leaf-glow" />}
            <text x={X} y={roadY(X) - 91} textAnchor="middle" lang="ja" style={{ ...fill(reached ? 'ink' : 'soft'), fontFamily: 'var(--font-kanji)', fontSize: 14, fontWeight: 700 }}>
              {station.name}
            </text>
            {gift && gifts.has(gift.gift) && (
              <text x={X + 50} y={roadY(X) - 168} textAnchor="middle" style={{ fill: 'var(--amber)', fontSize: 16 }}>
                ✦
              </text>
            )}
            <rect
              x={X - 50}
              y={roadY(X) - 192}
              width={100}
              height={96}
              fill="transparent"
              style={{ cursor: reached ? 'pointer' : 'default' }}
              onPointerEnter={() => onHover(i)}
              onPointerLeave={() => onHover(null)}
              onClick={() => reached && onOpen(i)}
            />
            {i === legs && !away && <Paw x={X} y={roadY(X) + 30} />}
          </g>
        );
      })}
      {away && legs < TOTAL_LEGS && tamaX > x0 - 60 && tamaX < x1 + 60 && (
        <g transform={`translate(${tamaX},${roadY(tamaX) + 6})`}>
          <TamaFigure pose="walk" facing={1} happy={false} postcard={false} purring={false} rolling={false} onPet={onTama} onRoll={onTama} />
        </g>
      )}
    </g>
  );
}
