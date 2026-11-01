import { useMemo } from 'react';

import type { Season } from '@/utils/garden';

import { fill, ink, stroke } from '../../garden/palette';
import { FERRY_LEG, FUJI, LAKES, MOUNTAINS, RIVERS, SEA_LABELS, isSeaAt, lakePoints, riverPoints, seaPoints, smoothPath } from '../geography';
import { PAPER, project, routePath } from '../route';

/**
 * The painting under the route (docs/pc-garden-journey.md 3): washi paper, the land tinted by the season, the sea with
 * rows of wave marks, mountains as soft ridges, Fuji at its true place, the big rivers, Lake Biwa, a title cartouche and
 * a compass. Same ink-wash palette and wobble filter as the garden (`--g-*` variables, set by the caller). The coastline
 * and the landmarks are drawn by hand from memory of the geography: painterly, not cartographic.
 */

function rng(seed: number) {
  let s = (seed * 2654435761) % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const f = (v: number) => v.toFixed(1);

/** Rows of small wave marks over the sea, one path. */
function waveMarks(): string {
  const random = rng(11);
  let d = '';
  for (let row = 0, y = 24; y < PAPER.height - 8; row++, y += 31) {
    for (let x = 18 + (row % 2) * 24; x < PAPER.width - 12; x += 48) {
      const px = x + (random() - 0.5) * 14;
      const py = y + (random() - 0.5) * 8;
      if (!isSeaAt(px, py) || !isSeaAt(px - 22, py) || !isSeaAt(px + 22, py) || !isSeaAt(px, py - 12) || !isSeaAt(px, py + 12)) continue;
      const w = 7 + random() * 4;
      d += `M${f(px - w)},${f(py)} q${f(w / 2)},-5 ${f(w)},0 q${f(w / 2)},5 ${f(w)},0 `;
    }
  }
  return d;
}

/** Blossom, summer green or autumn red flecks scattered over the land, seeded so they stay put. */
function flecks(season: Season): { x: number; y: number; r: number; tone: number }[] {
  const count = { spring: 70, summer: 30, autumn: 70, winter: 0 }[season];
  const random = rng(season.length * 97 + 3);
  const out: { x: number; y: number; r: number; tone: number }[] = [];
  for (let tries = 0; out.length < count && tries < count * 20; tries++) {
    const x = 30 + random() * (PAPER.width - 60);
    const y = 20 + random() * (PAPER.height - 40);
    if (isSeaAt(x, y) || isSeaAt(x, y + 20) || isSeaAt(x, y - 20)) continue;
    out.push({ x, y, r: 1.4 + random() * 1.8, tone: Math.floor(random() * 3) });
  }
  return out;
}

const FLECK_TONES: Record<Season, string[]> = {
  spring: ['#E8A0B2', '#F0B4C4', '#D88AA0'],
  summer: ['#86A872', '#6F9A66', '#9BBB82'],
  autumn: ['#E9B45A', '#D7783F', '#A8422F'],
  winter: [],
};

/** One mountain group: humps of a ridge, back row paler, with snow caps in winter. */
function Ridge({ index, season }: { index: number; season: Season }) {
  const m = MOUNTAINS[index];
  const centre = project(m.at[0], m.at[1]);
  const random = rng(index * 31 + 7);
  const slot = (m.span * 383) / m.humps;
  const humps = Array.from({ length: m.humps }, (_, i) => {
    const w = slot * (1.5 + random() * 0.5);
    const h = m.height * (0.65 + random() * 0.45);
    const x = centre.x + (i - (m.humps - 1) / 2) * slot + (random() - 0.5) * slot * 0.3;
    const y = centre.y + (i % 2 ? -8 : 6);
    return { x, y, w, h, back: i % 2 === 1 };
  }).sort((a, b) => Number(b.back) - Number(a.back));
  return (
    <g filter="url(#g-wobble)">
      {humps.map((h, i) => (
        <g key={i}>
          <path
            d={`M${f(h.x - h.w / 2)},${f(h.y)} C${f(h.x - h.w * 0.22)},${f(h.y - h.h)} ${f(h.x + h.w * 0.12)},${f(h.y - h.h * 1.04)} ${f(h.x + h.w / 2)},${f(h.y)} Z`}
            style={{ ...fill(h.back ? 'far' : 'hill'), ...ink(0.9), opacity: h.back ? 0.6 : 0.85 }}
          />
          {season === 'winter' && (
            <path
              d={`M${f(h.x - h.w * 0.14)},${f(h.y - h.h * 0.78)} Q${f(h.x - h.w * 0.02)},${f(h.y - h.h * 1.0)} ${f(h.x + h.w * 0.1)},${f(h.y - h.h * 0.82)} Q${f(h.x)},${f(h.y - h.h * 0.72)} ${f(h.x - h.w * 0.06)},${f(h.y - h.h * 0.78)} Z`}
              style={{ fill: '#FFF', opacity: 0.85 }}
            />
          )}
        </g>
      ))}
    </g>
  );
}

function Fuji({ season }: { season: Season }) {
  const p = project(FUJI[0], FUJI[1]);
  return (
    <g transform={`translate(${f(p.x)},${f(p.y)}) scale(0.78)`} filter="url(#g-wobble)">
      <path d="M-120,0 C-70,-30 -40,-100 -16,-124 L16,-124 C40,-100 70,-30 120,0 Z" style={{ ...fill('fuji'), ...ink(1.1), opacity: 0.92 }} />
      <path
        d="M-30,-96 C-26,-110 -20,-118 -16,-124 L16,-124 C20,-118 26,-110 30,-96 C20,-104 14,-90 4,-100 C-6,-90 -14,-106 -30,-96 Z"
        style={{ fill: '#FFF', opacity: season === 'summer' ? 0.55 : 0.92 }}
      />
      <text y={22} textAnchor="middle" lang="ja" className="journey-label">
        富士山
      </text>
    </g>
  );
}

function Cartouche() {
  return (
    <g transform="translate(40,26)" filter="url(#g-wobble)">
      <rect width={300} height={104} rx={6} style={{ ...fill('label'), stroke: 'var(--g-labelEdge)', strokeWidth: 2 }} />
      <rect x={6} y={6} width={288} height={92} rx={3} style={{ fill: 'none', stroke: 'var(--g-labelEdge)', strokeWidth: 0.8 }} />
      <text x={22} y={58} lang="ja" style={{ fill: 'var(--g-labelText)', fontSize: 46, fontFamily: 'var(--font-kanji)', fontWeight: 600 }}>
        東海道
      </text>
      <text x={178} y={44} lang="ja" style={{ fill: 'var(--g-labelText)', fontSize: 20, fontFamily: 'var(--font-kanji)' }}>
        五十三次
      </text>
      <text x={178} y={72} style={{ fill: 'var(--g-labelText)', fontSize: 13, fontFamily: 'var(--font-latin)', opacity: 0.8 }}>
        The Tōkaidō
      </text>
      <text x={22} y={86} style={{ fill: 'var(--g-labelText)', fontSize: 12, fontFamily: 'var(--font-latin)', opacity: 0.75 }}>
        日本橋 to 京都 · 55 stations
      </text>
    </g>
  );
}

function Compass() {
  return (
    <g transform={`translate(${PAPER.width - 112},${PAPER.height - 112})`} filter="url(#g-wobble)" opacity={0.85}>
      <circle r={46} style={{ fill: 'none', stroke: 'var(--g-ink)', strokeWidth: 1, opacity: 0.6 }} />
      <circle r={38} style={{ fill: 'none', stroke: 'var(--g-ink)', strokeWidth: 0.6, opacity: 0.5 }} />
      <path d="M0,-44 L7,0 L0,44 L-7,0 Z" style={{ ...fill('red'), ...ink(0.9) }} />
      <path d="M-44,0 L0,-7 L44,0 L0,7 Z" style={{ ...fill('card'), ...ink(0.9) }} />
      <text y={-54} textAnchor="middle" lang="ja" style={{ fill: 'var(--g-ink)', fontSize: 18, fontFamily: 'var(--font-kanji)' }}>
        北
      </text>
    </g>
  );
}

/** The whole painting for a season. The caller supplies the palette variables and the time-of-day veil. */
export function RouteMap({ season }: { season: Season }) {
  const sea = useMemo(() => smoothPath(seaPoints(), true), []);
  const waves = useMemo(waveMarks, []);
  const spots = useMemo(() => flecks(season), [season]);
  const tones = FLECK_TONES[season];
  return (
    <g>
      <rect width={PAPER.width} height={PAPER.height} fill="#F6F1E7" />
      <rect width={PAPER.width} height={PAPER.height} style={{ ...fill('hill'), opacity: season === 'winter' ? 0.55 : 0.4 }} />
      <rect width={PAPER.width} height={PAPER.height} filter="url(#j-grain)" opacity={0.5} />
      {/* far hills across the top of the sheet */}
      <g filter="url(#g-soft)" opacity={0.55}>
        <path d={`M0,70 ${Array.from({ length: 19 }, (_, i) => `L${i * 100},${f(46 + 20 * Math.sin(i * 1.3) + 12 * Math.sin(i * 3.1))}`).join(' ')} L${PAPER.width},70 Z`} style={fill('far')} />
      </g>
      {Array.from({ length: MOUNTAINS.length }, (_, i) => (
        <Ridge key={MOUNTAINS[i].name} index={i} season={season} />
      ))}
      <Fuji season={season} />
      {/* the sea: a washed halo on the land side of the coast, the water, its edge, rows of waves */}
      <g filter="url(#g-soft)">
        <path d={sea} style={{ fill: 'none', stroke: 'var(--g-waterEdge)', strokeWidth: 14, opacity: 0.3 }} />
      </g>
      <g filter="url(#g-wobble)">
        <path d={sea} style={{ ...fill('water'), stroke: 'var(--g-waterEdge)', strokeWidth: 2, opacity: 0.95 }} />
      </g>
      <path d={waves} style={{ ...stroke('waterEdge', 1), opacity: 0.55 }} />
      {SEA_LABELS.map((label) => {
        const p = project(label.at[0], label.at[1]);
        return (
          <text key={label.text} x={p.x} y={p.y} textAnchor="middle" lang="ja" className="journey-label sea">
            {label.text}
          </text>
        );
      })}
      {/* lakes and rivers */}
      <g filter="url(#g-wobble)">
        {LAKES.map((lake) => (
          <path key={lake.name} d={smoothPath(lakePoints(lake.name), true)} style={{ ...fill('water'), stroke: 'var(--g-waterEdge)', strokeWidth: 1.6 }} />
        ))}
        {RIVERS.map((river) => (
          <path key={river.name} d={smoothPath(riverPoints(river.name))} style={{ ...stroke('waterEdge', 3.4), strokeLinecap: 'round', opacity: 0.9 }} />
        ))}
      </g>
      <text x={project(35.25, 136.07).x} y={project(35.25, 136.07).y} textAnchor="middle" lang="ja" className="journey-label sea">
        琵琶湖
      </text>
      {/* the ferry over Ise Bay, 七里の渡し */}
      <path d={routePath(FERRY_LEG, FERRY_LEG + 1)} style={{ ...stroke('waterEdge', 3), strokeDasharray: '7 6', strokeLinecap: 'round' }} />
      {spots.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={p.r} style={{ fill: tones[p.tone], opacity: 0.7 }} />
      ))}
      <Cartouche />
      <Compass />
    </g>
  );
}
