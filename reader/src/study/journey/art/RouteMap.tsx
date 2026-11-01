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

/** One mountain group: a skyline of uneven peaks, the far row paler, a shaded side to each peak, snow caps in winter. */
function Ridge({ index, season }: { index: number; season: Season }) {
  const m = MOUNTAINS[index];
  const centre = project(m.at[0], m.at[1]);
  const random = rng(index * 31 + 7);
  const width = m.span * 383;
  // Two rows, the back one higher and paler; each a run of peaks with saddles between.
  const rows = [0, 1].map((row) => {
    const count = m.humps + 1 + row;
    const baseY = centre.y + (row === 0 ? 8 : -6);
    const xs = Array.from({ length: count }, (_, i) => centre.x - width / 2 + (i + 0.5 + (random() - 0.5) * 0.5) * (width / count));
    const peaks = xs.map((x) => ({ x, h: m.height * (0.45 + random() * 0.7) * (row === 1 ? 1.12 : 1) }));
    const left = { x: centre.x - width / 2 - 20, y: baseY };
    const right = { x: centre.x + width / 2 + 20, y: baseY };
    const outline = [left];
    for (let i = 0; i < peaks.length; i++) {
      const peak = { x: peaks[i].x, y: baseY - peaks[i].h };
      const before = outline[outline.length - 1];
      outline.push({ x: (before.x + peak.x) / 2, y: baseY - (baseY - before.y) * 0.3 - 4 }, peak);
    }
    outline.push({ x: (outline[outline.length - 1].x + right.x) / 2, y: baseY - 6 }, right);
    const d = `${smoothPath(outline)} L${f(right.x)},${f(baseY + 2)} L${f(left.x)},${f(baseY + 2)} Z`;
    return { d, peaks, baseY, row };
  });
  return (
    <g filter="url(#g-wobble)">
      {rows
        .slice()
        .reverse()
        .map((r) => (
          <g key={r.row}>
            <path d={r.d} style={{ ...fill(r.row === 1 ? 'far' : 'hill'), ...ink(0.9), opacity: r.row === 1 ? 0.6 : 0.88 }} />
            {r.peaks.map((p, i) => (
              <g key={i}>
                {/* the shaded side of the peak, and two strokes down it */}
                <path d={`M${f(p.x)},${f(r.baseY - p.h)} L${f(p.x + p.h * 0.55)},${f(r.baseY)} L${f(p.x + p.h * 0.1)},${f(r.baseY)} Z`} style={{ fill: '#000', opacity: 0.1 }} />
                <path d={`M${f(p.x + 3)},${f(r.baseY - p.h * 0.7)} l${f(p.h * 0.12)},${f(p.h * 0.35)} M${f(p.x + 8)},${f(r.baseY - p.h * 0.45)} l${f(p.h * 0.1)},${f(p.h * 0.25)}`} style={{ ...stroke('ink', 0.7), opacity: 0.35 }} />
                {season === 'winter' && (
                  <path d={`M${f(p.x - p.h * 0.2)},${f(r.baseY - p.h * 0.72)} L${f(p.x)},${f(r.baseY - p.h)} L${f(p.x + p.h * 0.2)},${f(r.baseY - p.h * 0.72)} Q${f(p.x + p.h * 0.05)},${f(r.baseY - p.h * 0.62)} ${f(p.x - p.h * 0.2)},${f(r.baseY - p.h * 0.72)} Z`} style={{ fill: '#FFF', opacity: 0.88 }} />
                )}
              </g>
            ))}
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
      {/* lakes and rivers */}
      <g filter="url(#g-wobble)">
        {LAKES.map((lake) => (
          <path key={lake.name} d={smoothPath(lakePoints(lake.name), true)} style={{ ...fill('water'), stroke: 'var(--g-waterEdge)', strokeWidth: 1.6 }} />
        ))}
        {RIVERS.map((river) => (
          <path key={river.name} d={smoothPath(riverPoints(river.name))} style={{ ...stroke('waterEdge', 3.4), strokeLinecap: 'round', opacity: 0.9 }} />
        ))}
      </g>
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

/** The names on the sea, the lake and Fuji: drawn above the night wash so they stay readable. */
export function MapLabels() {
  const fuji = project(FUJI[0], FUJI[1]);
  return (
    <g pointerEvents="none">
      {SEA_LABELS.map((label) => {
        const p = project(label.at[0], label.at[1]);
        return (
          <text key={label.text} x={p.x} y={p.y} textAnchor="middle" lang="ja" className="journey-label sea">
            {label.text}
          </text>
        );
      })}
      <text x={project(35.25, 136.07).x} y={project(35.25, 136.07).y} textAnchor="middle" lang="ja" className="journey-label sea">
        琵琶湖
      </text>
      <text x={fuji.x} y={fuji.y + 22} textAnchor="middle" lang="ja" className="journey-label">
        富士山
      </text>
    </g>
  );
}
