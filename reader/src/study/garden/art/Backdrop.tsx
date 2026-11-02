import { fill, ink, stroke } from '../palette';
import { cloud } from './Tree';

/**
 * The far side of the garden (docs/pc-garden.md 2, 3): a long house with its own big tiled roof behind the back fence, a
 * storehouse at its end, trees, shrubs and bamboo along the wall, clouds, birds and a higher mountain ridge. All seeded, so
 * it looks the same every time; drawn behind the fence and beds. The veranda is this house's front corner (x < 340).
 */
const GROUND_Y = 336;
const WALL_FROM = 342;
const BAY = 130;

function rng(seed: number) {
  let s = (seed * 2654435761) % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Where the house ends and the storehouse begins: long enough to fill the back, short of the gate. */
export function houseEnd(sceneWidth: number): number {
  return Math.max(700, Math.min(sceneWidth - 420, 1560));
}

/** The paper windows of the house's wall, for drawing and for lighting them at night. */
export function houseWindows(sceneWidth: number): { x: number; y: number; w: number; h: number }[] {
  const out: { x: number; y: number; w: number; h: number }[] = [];
  const end = houseEnd(sceneWidth);
  for (let i = 0, x = WALL_FROM; x + BAY <= end - 40; i++, x += BAY) {
    if (i % 3 !== 1) out.push({ x: x + 16, y: 116, w: 98, h: 172 });
  }
  return out;
}

export function KawaraDefs() {
  return (
    <pattern id="g-kawara" width="18" height="11" patternUnits="userSpaceOnUse">
      <path d="M0,10.5 L18,10.5" style={stroke('roofLine', 1.1)} />
      <path d="M9,0 L9,10.5" style={{ ...stroke('roofLine', 0.8), opacity: 0.7 }} />
    </pattern>
  );
}

/** A higher, paler mountain ridge, soft clouds high in the sky and a few birds. */
export function FarScenery({ width }: { width: number }) {
  const ridge = (() => {
    let d = `M-60,${GROUND_Y}`;
    for (let x = -60; x <= width + 60; x += 50) {
      d += ` L${x},${GROUND_Y - 74 - 46 * Math.abs(Math.sin(x / 310 + 1)) - 22 * Math.sin(x / 97)}`;
    }
    return `${d} L${width + 60},${GROUND_Y} Z`;
  })();
  const r = rng(41);
  const clouds = Array.from({ length: Math.ceil(width / 230) + 3 }, (_, i) => ({
    x: i * 230 - 120 + r() * 120,
    y: -760 + r() * 900,
    s: 0.7 + r() * 1.1,
  }));
  const birds = Array.from({ length: Math.ceil(width / 600) + 1 }, (_, i) => ({ x: 120 + i * 600 + r() * 380, y: -380 + r() * 400 }));
  return (
    <g>
      <g filter="url(#g-soft)">
        <path d={ridge} style={{ ...fill('far'), opacity: 0.3 }} />
      </g>
      <g filter="url(#g-cloud)" pointerEvents="none">
        {clouds.map((c, i) => (
          <g key={i} transform={`translate(${c.x},${c.y}) scale(${c.s})`} style={{ fill: '#FFFFFF', opacity: 0.5 }}>
            <ellipse rx={90} ry={16} />
            <ellipse cx={-34} cy={-10} rx={46} ry={16} />
            <ellipse cx={30} cy={-12} rx={56} ry={18} />
          </g>
        ))}
      </g>
      {birds.map((b, i) => (
        <g key={i} transform={`translate(${b.x},${b.y})`} pointerEvents="none" style={{ opacity: 0.55 }}>
          <path d="M0,0 q7,-8 14,0 q7,-8 14,0" style={stroke('ink', 1.3)} />
          <path d="M38,-14 q5,-6 10,0 q5,-6 10,0" style={stroke('ink', 1.1)} />
          <path d="M20,16 q4,-5 8,0 q4,-5 8,0" style={stroke('ink', 1)} />
        </g>
      ))}
    </g>
  );
}

/** The long house: wall of paper windows between wood posts, a skirt of stone, the eave and the big roof above. */
export function BigHouse({ width }: { width: number }) {
  const end = houseEnd(width);
  const bays: { x: number; window: boolean }[] = [];
  for (let i = 0, x = WALL_FROM; x + BAY <= end - 40; i++, x += BAY) bays.push({ x, window: i % 3 !== 1 });
  const kuraX = end + 12;
  const hasKura = width - kuraX > 330;
  return (
    <g>
      {/* The big roof, behind the veranda's own eave. */}
      <path d={`M-14,44 L44,-72 L${end - 34},-72 L${end + 14},44 Z`} style={{ ...fill('roof'), ...ink(1.2) }} />
      <path d={`M-14,44 L44,-72 L${end - 34},-72 L${end + 14},44 Z`} fill="url(#g-kawara)" />
      <path d={`M-4,26 L${end + 4},26`} style={{ ...stroke('roofLine', 1.2), opacity: 0.6 }} />
      <rect x={38} y={-84} width={end - 70} height={14} rx={3} style={{ ...fill('roofLine'), ...ink(1.1) }} />
      {[38, end - 34].map((x) => (
        <circle key={x} cx={x} cy={-78} r={9} style={{ ...fill('roofLine'), ...ink(1.1) }} />
      ))}
      {/* The wall. */}
      <rect x={30} y={76} width={end - 40} height={GROUND_Y - 76} style={fill('shoji')} />
      {bays.map((b) => (
        <g key={b.x}>
          {b.window ? (
            <>
              <rect x={b.x + 16} y={116} width={98} height={172} style={{ ...fill('shoji'), ...ink(1) }} />
              <rect x={b.x + 16} y={116} width={98} height={172} fill="url(#g-lattice)" />
              <rect x={b.x + 12} y={288} width={106} height={8} style={{ ...fill('wood'), ...ink(0.8) }} />
            </>
          ) : (
            <rect x={b.x + 44} y={132} width={42} height={30} style={{ ...fill('room'), ...ink(0.8) }} />
          )}
          <rect x={b.x} y={76} width={9} height={GROUND_Y - 76} style={{ ...fill('wood'), ...ink(0.8) }} />
        </g>
      ))}
      <rect x={30} y={76} width={end - 40} height={10} style={{ ...fill('wood'), ...ink(1) }} />
      <rect x={30} y={318} width={end - 40} height={GROUND_Y - 318} style={{ ...fill('stone'), ...ink(0.8) }} />
      {/* The eave, continuing the veranda's to the end of the house. */}
      <path d={`M322,40 L${end + 14},40 L${end - 6},76 L304,76 Z`} style={{ ...fill('roof'), ...ink(1.2) }} />
      <path d={`M322,58 L${end + 8},58`} style={{ ...stroke('roofLine', 16), strokeDasharray: '2 10' }} />
      <rect x={30} y={76} width={end - 40} height={GROUND_Y - 76} style={{ fill: 'var(--g-sky2)', opacity: 0.2 }} />
      {hasKura && (
        <g transform={`translate(${kuraX},0)`}>
          <path d="M-8,52 L60,-40 L128,52 Z" style={{ ...fill('roof'), ...ink(1.2) }} />
          <path d="M-8,52 L60,-40 L128,52 Z" fill="url(#g-kawara)" />
          <rect x={0} y={52} width={120} height={GROUND_Y - 52} style={{ ...fill('cream'), ...ink(1) }} />
          <rect x={0} y={218} width={120} height={GROUND_Y - 218} style={fill('patchDark')} />
          {Array.from({ length: 10 }, (_, i) => (
            <path key={i} d={`M${i * 14 - 4},218 L${i * 14 + 18},${GROUND_Y} M${i * 14 + 18},218 L${i * 14 - 4},${GROUND_Y}`} style={{ stroke: '#F4EFE6', strokeWidth: 1.4, opacity: 0.8 }} />
          ))}
          <rect x={42} y={100} width={36} height={46} rx={2} style={{ ...fill('room'), ...ink(1) }} />
          <path d="M51,100 L51,146 M60,100 L60,146 M69,100 L69,146" style={stroke('soft', 1)} />
          <rect x={0} y={206} width={120} height={12} style={{ ...fill('wood'), ...ink(0.8) }} />
        </g>
      )}
    </g>
  );
}

export interface BackTree {
  x: number;
  h: number;
  s: number;
}

/** The trees along the back, seeded by the scene's width. */
export function backTrees(width: number): BackTree[] {
  const r = rng(17);
  const trees: BackTree[] = [];
  for (let x = 420; x < width - 260; x += 300 + r() * 220) trees.push({ x, h: 110 + r() * 60, s: 0.62 + r() * 0.3 });
  return trees;
}

/** A tree's parts in its own coordinates: the trunk, the two branches and the three foliage pads [cx, cy, rx, ry]. */
function treeParts(t: BackTree) {
  return {
    trunk: `M-5,0 C-6,-${t.h * 0.4} 4,-${t.h * 0.6} 0,-${t.h}`,
    branches: `M0,-${t.h * 0.55} C20,-${t.h * 0.7} 34,-${t.h * 0.8} 46,-${t.h * 0.82} M-1,-${t.h * 0.45} C-22,-${t.h * 0.6} -34,-${t.h * 0.7} -48,-${t.h * 0.72}`,
    pads: [
      [0, -t.h - 6, 52, 28],
      [46, -t.h * 0.82 - 4, 38, 20],
      [-48, -t.h * 0.72 - 4, 38, 20],
    ] as [number, number, number, number][],
  };
}

/** Soft light in the house's paper windows at night, drawn over the dark wash. */
export function HouseLights({ width, amount, x0, x1 }: { width: number; amount: number; x0: number; x1: number }) {
  const lit = houseWindows(width).filter((w) => w.x + w.w >= x0 && w.x <= x1);
  const trees = backTrees(width).filter((t) => t.x + 120 * t.s >= x0 && t.x - 120 * t.s <= x1);
  return (
    <g opacity={amount} pointerEvents="none" mask="url(#g-house-lit-mask)">
      {/* The trees stand in front of the wall: they cover the lit windows behind them. */}
      <mask id="g-house-lit-mask" maskUnits="userSpaceOnUse" x={-100} y={-200} width={width + 400} height={700}>
        <rect x={-100} y={-200} width={width + 400} height={700} fill="#fff" />
        {trees.map((t) => {
          const parts = treeParts(t);
          return (
            <g key={t.x} transform={`translate(${t.x},${GROUND_Y}) scale(${t.s})`}>
              <path d={parts.trunk} stroke="#000" strokeWidth={11} fill="none" />
              <path d={parts.branches} stroke="#000" strokeWidth={5} fill="none" />
              {parts.pads.map(([cx, cy, rx, ry], i) => (
                <path key={i} d={cloud(cx, cy, rx, ry)} fill="#000" />
              ))}
            </g>
          );
        })}
      </mask>
      {lit.map((w) => (
        <g key={w.x}>
          <rect x={w.x} y={w.y} width={w.w} height={w.h} style={{ fill: '#F2D59C' }} />
          <rect x={w.x} y={w.y} width={w.w} height={w.h} fill="url(#g-lattice)" />
          <rect x={w.x - 6} y={w.y + w.h - 14} width={w.w + 12} height={20} filter="url(#g-glow)" style={{ fill: '#E6B970', opacity: 0.45 }} />
        </g>
      ))}
    </g>
  );
}

/**
 * Trees, shrubs and bamboo along the back: a maple, plum or cherry (by season) every few hundred units, rounded shrubs
 * at the fence's foot and a few clumps of bamboo. In front of the house wall and behind the fence.
 */
export function BackGreenery({ width }: { width: number }) {
  const r = rng(17);
  const trees = backTrees(width);
  const shrubs: { x: number; rx: number; tone: number }[] = [];
  for (let x = 60; x < width - 140; x += 46 + r() * 60) shrubs.push({ x, rx: 20 + r() * 22, tone: Math.floor(r() * 2) });
  const bamboo: number[] = [];
  for (let x = houseEnd(width) + 190; x < width - 200; x += 520 + r() * 300) bamboo.push(x);
  return (
    <g>
      {bamboo.map((bx) => (
        <g key={bx}>
          {[0, 9, 19, 29, 38].map((dx, i) => {
            const h = 190 + ((i * 37 + bx) % 70);
            return (
              <g key={dx}>
                <path d={`M${bx + dx},${GROUND_Y} L${bx + dx + (i - 2) * 2},${GROUND_Y - h}`} style={{ ...stroke('bamboo', 5.5), opacity: 0.95 }} />
                {[0.3, 0.55, 0.8].map((k) => (
                  <path key={k} d={`M${bx + dx - 3 + (i - 2) * 2 * k},${GROUND_Y - h * k} l6,0`} style={stroke('ink', 1)} />
                ))}
                <path d={`M${bx + dx + (i - 2) * 2},${GROUND_Y - h} l-20,-9 M${bx + dx + (i - 2) * 2},${GROUND_Y - h + 6} l22,-5 M${bx + dx + (i - 2) * 2},${GROUND_Y - h + 14} l-18,2`} style={stroke('leaf', 2.4)} />
              </g>
            );
          })}
        </g>
      ))}
      {trees.map((t) => (
        <g key={t.x}>
          {/* a shadow on the ground and shrubs at the foot, so the tree stands in the garden instead of on the wall */}
          <ellipse cx={t.x + 10} cy={GROUND_Y + 2} rx={52 * t.s} ry={7} style={{ fill: '#2E2720', opacity: 0.22 }} />
          <path d={cloud(t.x - 26 * t.s, GROUND_Y - 4, 22 * t.s, 10)} style={{ ...fill('leaf'), ...ink(0.9) }} />
          <path d={cloud(t.x + 24 * t.s, GROUND_Y - 3, 18 * t.s, 8)} style={{ ...fill('stem'), ...ink(0.9) }} />
        </g>
      ))}
      {trees.map((t) => (
        <g key={`crown-${t.x}`} transform={`translate(${t.x},${GROUND_Y}) scale(${t.s})`}>
          <path d={treeParts(t).trunk} style={stroke('ink', 11)} />
          <path d={treeParts(t).trunk} style={stroke('trunk', 8)} />
          <path d={treeParts(t).branches} style={stroke('trunk', 4)} />
          {treeParts(t).pads.map(([cx, cy, rx, ry], i) => (
            <g key={i}>
              <path d={cloud(cx + 2, cy + ry * 0.35, rx, ry)} style={{ ...fill('pad0'), opacity: 0.6 }} />
              <path d={cloud(cx, cy, rx, ry)} style={{ ...fill('pad1'), ...ink(1) }} />
              <path d={cloud(cx - rx * 0.18, cy - ry * 0.18, rx * 0.58, ry * 0.5)} style={{ ...fill('pad2'), opacity: 0.55 }} />
            </g>
          ))}
        </g>
      ))}
      {shrubs.map((s) => (
        <g key={s.x}>
          <path d={cloud(s.x + 1, GROUND_Y - 6, s.rx, 11)} style={{ ...fill('leaf'), ...ink(0.9) }} />
          <path d={cloud(s.x - s.rx * 0.2, GROUND_Y - 9, s.rx * 0.55, 6)} style={{ ...(s.tone ? fill('leafLight') : fill('stem')), opacity: 0.7 }} />
        </g>
      ))}
    </g>
  );
}
