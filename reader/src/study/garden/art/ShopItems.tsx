import type { Season } from '@/utils/garden';

import { fill, ink, stroke } from '../palette';

/**
 * What the shop sells for the garden (docs/pc-shop.md 4.1, 4.3), drawn in the garden's ink style (docs/pc-garden.md 10):
 * the palette's colours, 1.2 / 0.8 outlines. Each is drawn with its foot at (0, 0) and grows upward (negative y); an item
 * that hangs (the blind) starts at (0, 0) and hangs down. The scroll puts it on its slot; the shop's rows draw it small
 * with `ITEM_VIEW`. `season` is for pieces that wear the weather (the snow cap on the winter lantern).
 */
type Art = (props: { season: Season }) => React.ReactNode;

const IRIS = '#8A74C4';

const ART: Record<string, Art> = {
  'moss-stone': () => (
    <g>
      <ellipse cy={-6} rx={15} ry={9} style={{ ...fill('stone'), ...ink(1) }} />
      <path d="M-13,-9 C-8,-18 8,-18 13,-9 C6,-12 -6,-12 -13,-9 Z" style={{ ...fill('leaf'), ...ink(0.6) }} />
      <ellipse cx={-5} cy={-8} rx={4} ry={1.6} style={fill('leafLight')} />
    </g>
  ),
  'bamboo-spout': () => (
    <g>
      <path d="M-26,0 L-26,-48" style={stroke('ink', 5.4)} />
      <path d="M-26,0 L-26,-48" style={stroke('bamboo', 3.6)} />
      <path d="M-26,-44 L-6,-26" style={stroke('ink', 6.4)} />
      <path d="M-26,-44 L-6,-26" style={stroke('bamboo', 4.4)} />
      <ellipse cx={8} cy={-7} rx={22} ry={8} style={{ ...fill('stone'), ...ink(1.1) }} />
      <ellipse cx={8} cy={-9} rx={16} ry={5} style={fill('water')} />
      <path d="M-5,-24 L-5,-14" style={{ ...stroke('waterEdge', 1.4), strokeDasharray: '2 3' }} />
    </g>
  ),
  scarecrow: () => (
    <g>
      <path d="M0,0 L0,-58" style={stroke('wood', 3)} />
      <path d="M-20,-40 L20,-40" style={stroke('wood', 3)} />
      <path d="M-13,-42 L13,-42 L9,-22 L-9,-22 Z" style={{ ...fill('cloth'), ...ink(1) }} />
      <path d="M-20,-40 L-24,-30 M20,-40 L24,-30" style={stroke('straw', 2)} />
      <circle cy={-50} r={6.4} style={{ ...fill('fur'), ...ink(1) }} />
      <ellipse cy={-55} rx={13} ry={3.2} style={{ ...fill('straw'), ...ink(0.9) }} />
      <path d="M-6,-56 C-6,-65 6,-65 6,-56 Z" style={{ ...fill('straw'), ...ink(0.9) }} />
      <path d="M-2.6,-50 L-1.6,-50 M1.6,-50 L2.6,-50" style={stroke('ink', 1)} />
    </g>
  ),
  'stone-trio': () => (
    <g>
      {[
        [-17, 32, 9],
        [0, 46, 11],
        [16, 28, 8],
      ].map(([x, h, w]) => (
        <g key={x}>
          <path d={`M${x - w},0 C${x - w - 2},${-h * 0.5} ${x - w + 3},${-h} ${x},${-h} C${x + w - 3},${-h} ${x + w + 2},${-h * 0.5} ${x + w},0 Z`} style={{ ...fill('stone'), ...ink(1.1) }} />
          <path d={`M${x - w * 0.4},${-h * 0.8} C${x},${-h * 0.95} ${x + w * 0.4},${-h * 0.85} ${x + w * 0.5},${-h * 0.6}`} style={stroke('stoneTop', 2)} />
        </g>
      ))}
    </g>
  ),
  'oki-doro': () => (
    <g>
      <rect x={-8} y={-6} width={16} height={6} style={{ ...fill('stone'), ...ink(1) }} />
      <rect x={-3} y={-22} width={6} height={16} style={{ ...fill('stone'), ...ink(1) }} />
      <rect x={-8} y={-35} width={16} height={13} style={{ ...fill('stone'), ...ink(1) }} />
      <rect x={-4} y={-32} width={8} height={7} style={{ ...fill('gold'), opacity: 0.55 }} />
      <path d="M-14,-35 L0,-46 L14,-35 Z" style={{ ...fill('stone'), ...ink(1) }} />
      <circle cy={-48} r={2.2} style={{ ...fill('stone'), ...ink(0.8) }} />
    </g>
  ),
  'yukimi-doro': ({ season }) => (
    <g>
      <path d="M-17,0 L-5,-27 M17,0 L5,-27 M0,0 L0,-27" style={stroke('ink', 5)} />
      <path d="M-17,0 L-5,-27 M17,0 L5,-27 M0,0 L0,-27" style={stroke('stone', 3.2)} />
      <path d="M-25,-31 C-14,-37 14,-37 25,-31 L22,-27 L-22,-27 Z" style={{ ...fill('stone'), ...ink(1) }} />
      <rect x={-8} y={-44} width={16} height={13} style={{ ...fill('stone'), ...ink(1) }} />
      <rect x={-4.5} y={-41} width={9} height={7} style={{ ...fill('gold'), opacity: 0.55 }} />
      <path d="M-28,-44 C-14,-60 14,-60 28,-44 Z" style={{ ...fill('stone'), ...ink(1.1) }} />
      <circle cy={-60} r={2.6} style={{ ...fill('stone'), ...ink(0.8) }} />
      {season === 'winter' && <path d="M-26,-45 C-14,-58 14,-58 26,-45 C14,-50 -14,-50 -26,-45 Z" fill="#FFFFFF" opacity={0.95} />}
    </g>
  ),
  irises: () => (
    <g>
      <ellipse cy={1} rx={22} ry={4} style={{ ...stroke('waterEdge', 1), opacity: 0.6 }} />
      {[
        [-14, -34, -9],
        [-6, -42, -3],
        [3, -46, 4],
        [11, -38, 10],
        [18, -30, 16],
      ].map(([x0, y, x1]) => (
        <g key={x0}>
          <path d={`M${x0},0 C${x0},${y * 0.4} ${x1},${y * 0.7} ${x1},${y}`} style={stroke('leaf', 2.2)} />
          <path d={`M${x1},${y} C${x1 - 4},${y - 4} ${x1 - 2},${y - 9} ${x1},${y - 11} C${x1 + 3},${y - 8} ${x1 + 5},${y - 4} ${x1},${y} Z`} style={{ fill: IRIS, ...ink(0.6) }} />
          <circle cx={x1} cy={y - 3} r={1.2} style={fill('gold')} />
        </g>
      ))}
    </g>
  ),
  yatsuhashi: () => (
    <g>
      {[-72, -8, 56].map((x) => (
        <path key={x} d={`M${x},0 L${x},6 M${x + 40},0 L${x + 40},6`} style={stroke('wood', 3)} />
      ))}
      <rect x={-90} y={-4} width={52} height={6} style={{ ...fill('wood'), ...ink(1) }} />
      <rect x={-40} y={-13} width={80} height={6} style={{ ...fill('deck'), ...ink(1) }} />
      <rect x={38} y={-4} width={52} height={6} style={{ ...fill('wood'), ...ink(1) }} />
      <path d="M-30,-13 L-30,-7 M-10,-13 L-10,-7 M10,-13 L10,-7 M30,-13 L30,-7" style={stroke('deckLine', 0.8)} />
      <path d="M-40,-8 L-40,-3 M40,-8 L40,-3" style={stroke('ink', 1)} />
    </g>
  ),
  taikobashi: () => (
    <g>
      <ellipse cx={-90} cy={2} rx={12} ry={5} style={{ ...fill('stone'), ...ink(1) }} />
      <ellipse cx={90} cy={2} rx={12} ry={5} style={{ ...fill('stone'), ...ink(1) }} />
      <path d="M-90,-2 C-58,-56 58,-56 90,-2" style={stroke('ink', 9)} />
      <path d="M-90,-2 C-58,-56 58,-56 90,-2" style={stroke('red', 7)} />
      <path d="M-84,-12 C-56,-66 56,-66 84,-12" style={stroke('ink', 3.4)} />
      <path d="M-84,-12 C-56,-66 56,-66 84,-12" style={stroke('red', 2)} />
      {[-72, -48, -24, 0, 24, 48, 72].map((x) => {
        const t = (x + 90) / 180;
        const y = -2 - 4 * 3 * t * (1 - t) * 12.4;
        return <path key={x} d={`M${x},${y} L${x},${y - 11}`} style={stroke('red', 1.6)} />;
      })}
      <circle cx={-86} cy={-14} r={2.4} style={{ ...fill('gold'), ...ink(0.6) }} />
      <circle cx={86} cy={-14} r={2.4} style={{ ...fill('gold'), ...ink(0.6) }} />
    </g>
  ),
  susuki: () => (
    <g>
      {[
        [-14, -44, -22],
        [-6, -52, -9],
        [3, -56, 6],
        [11, -48, 20],
      ].map(([x0, y, x1]) => (
        <g key={x0}>
          <path d={`M${x0},0 C${x0},${y * 0.5} ${x1},${y * 0.8} ${x1},${y}`} style={stroke('straw', 1.6)} />
          <path d={`M${x1},${y} C${x1 - 3},${y - 8} ${x1 + 1},${y - 16} ${x1 + 2},${y - 20} C${x1 + 6},${y - 14} ${x1 + 5},${y - 6} ${x1},${y} Z`} style={{ ...fill('dry'), ...ink(0.5) }} />
        </g>
      ))}
      <rect x={14} y={-8} width={22} height={3} style={{ ...fill('wood'), ...ink(0.8) }} />
      <rect x={16} y={-5} width={18} height={5} style={{ ...fill('wood'), ...ink(0.8) }} />
      {[[21, -13], [29, -13], [25, -20]].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r={4.2} style={{ ...fill('fur'), ...ink(0.6) }} />
      ))}
    </g>
  ),
  nodate: () => (
    <g>
      <rect x={-30} y={-16} width={60} height={6} style={{ ...fill('wood'), ...ink(1) }} />
      <path d="M-26,-10 L-26,0 M26,-10 L26,0" style={stroke('wood', 3)} />
      <path d="M-4,-16 L-4,-66" style={stroke('wood', 2)} />
      <path d="M-36,-52 C-26,-76 22,-76 32,-52 Z" style={{ ...fill('red'), ...ink(1.1) }} />
      <path d="M-4,-72 L-24,-52 M-4,-72 L-4,-52 M-4,-72 L16,-52" style={stroke('ink', 0.6)} />
      <path d="M-4,-52 C-14,-48 -26,-52 -36,-52 M-4,-52 C6,-48 20,-52 32,-52" style={stroke('red', 0.8)} />
      <path d="M12,-16 L13,-24 L21,-24 L22,-16 Z" style={{ ...fill('tea'), ...ink(0.8) }} />
    </g>
  ),
  kadomatsu: () => (
    <g>
      <path d="M-14,-6 C-10,-14 -4,-12 0,-8 C4,-12 10,-14 14,-6 L16,0 L-16,0 Z" style={{ ...fill('leaf'), ...ink(0.9) }} />
      {[-9, 0, 9].map((x) => (
        <path key={x} d={`M${x},-8 l-6,-10 M${x},-8 l0,-12 M${x},-8 l6,-10`} style={stroke('stem', 1.2)} />
      ))}
      {[
        [-7, 52],
        [5, 40],
      ].map(([x, h]) => (
        <g key={x}>
          <path d={`M${x - 4.5},-4 L${x - 4.5},${-h + 3} L${x},${-h - 3} L${x + 4.5},${-h + 3} L${x + 4.5},-4 Z`} style={{ ...fill('leafLight'), ...ink(1) }} />
          <path d={`M${x - 4.5},${-h * 0.5} L${x + 4.5},${-h * 0.5} M${x - 4.5},${-h * 0.2} L${x + 4.5},${-h * 0.2}`} style={stroke('stem', 0.9)} />
        </g>
      ))}
      <path d="M-16,-10 L16,-10" style={stroke('straw', 3)} />
      <path d="M-8,-10 L-8,-4 M0,-10 L0,-5 M8,-10 L8,-4" style={stroke('red', 1.2)} />
    </g>
  ),
  koinobori: () => (
    <g>
      <path d="M0,0 L0,-96" style={stroke('ink', 3.4)} />
      <path d="M0,0 L0,-96" style={stroke('bamboo', 2)} />
      <circle cy={-99} r={4} style={{ ...fill('gold'), ...ink(0.8) }} />
      {[
        [-86, 'ink', 'red'],
        [-72, 'ink', 'cloth'],
        [-58, 'ink', 'water'],
      ].map(([y, , colour], i) => (
        <g key={y} className="garden-chime" style={{ animationDelay: `${-i * 0.7}s` }}>
          <path d={`M2,${y} C14,${(y as number) - 6} 30,${(y as number) - 2} 44,${(y as number) - 5} L38,${(y as number) + 4} C28,${(y as number) + 10} 14,${(y as number) + 6} 2,${(y as number) + 5} Z`} style={{ ...fill(colour as string), ...ink(0.9) }} />
          <circle cx={36} cy={(y as number) - 1} r={1.3} style={fill('ink')} />
          <path d={`M44,${(y as number) - 5} L50,${(y as number) - 9} L50,${(y as number) + 1} Z`} style={{ ...fill(colour as string), ...ink(0.8) }} />
        </g>
      ))}
    </g>
  ),
  sudare: () => (
    <g>
      <rect x={-28} y={-2} width={56} height={9} rx={4} style={{ ...fill('bamboo'), ...ink(1) }} />
      <rect x={-25} y={7} width={50} height={46} style={{ ...fill('straw'), ...ink(0.9) }} />
      <path d="M-20,7 L-20,53 M-14,7 L-14,53 M-8,7 L-8,53 M-2,7 L-2,53 M4,7 L4,53 M10,7 L10,53 M16,7 L16,53 M22,7 L22,53" style={stroke('bamboo', 0.7)} />
      <path d="M-25,20 L25,20 M-25,40 L25,40" style={stroke('red', 1.4)} />
    </g>
  ),
  'toy-yarn': () => (
    <g>
      <circle cy={-8} r={8} style={{ ...fill('red'), ...ink(0.9) }} />
      <path d="M-6,-12 C-2,-6 3,-5 7,-9 M-7,-7 C-3,-1 3,0 6,-4 M-3,-15 C2,-12 6,-12 8,-9" style={stroke('cushion', 0.8)} />
      <path d="M7,-3 C14,0 18,-2 24,2" style={stroke('red', 1.2)} />
    </g>
  ),
  'toy-jarashi': () => (
    <g>
      <path d="M0,0 C4,-14 10,-26 18,-36" style={stroke('stem', 1.4)} />
      <path d="M18,-36 C14,-38 12,-44 16,-48 C22,-46 24,-40 18,-36 Z" style={{ ...fill('straw'), ...ink(0.6) }} />
      <path d="M20,-40 l5,-3 M19,-37 l6,0 M18,-35 l5,3" style={stroke('straw', 0.8)} />
    </g>
  ),
  'toy-temari': () => (
    <g>
      <circle cy={-9} r={9} style={{ ...fill('card'), ...ink(0.9) }} />
      <path d="M-9,-9 C-4,-14 4,-14 9,-9 M-9,-9 C-4,-4 4,-4 9,-9 M0,-18 C-5,-12 -5,-6 0,0 M0,-18 C5,-12 5,-6 0,0" style={stroke('red', 1.3)} />
      <path d="M-8,-5 C-3,-8 3,-8 8,-5" style={stroke('cloth', 1.3)} />
      <circle cy={-9} r={1.6} style={fill('gold')} />
    </g>
  ),
};

/** A shop item drawn at its foot (0, 0); null for an id with no drawing (a newer catalogue's item). */
export function GardenItem({ id, season }: { id: string; season: Season }) {
  const art = ART[id];
  return art ? <g>{art({ season })}</g> : null;
}

export const hasItemArt = (id: string): boolean => id in ART;

/** The box each item occupies, `x y w h` around its foot, for the shop's small pictures and the preview's outline. */
export const ITEM_VIEW: Record<string, string> = {
  'moss-stone': '-20 -22 40 28',
  'bamboo-spout': '-34 -56 66 62',
  scarecrow: '-28 -68 56 70',
  'stone-trio': '-30 -52 60 56',
  'oki-doro': '-18 -54 36 58',
  'yukimi-doro': '-32 -66 64 72',
  irises: '-26 -62 52 68',
  yatsuhashi: '-94 -18 188 30',
  taikobashi: '-102 -70 204 80',
  susuki: '-30 -80 70 84',
  nodate: '-40 -80 76 86',
  kadomatsu: '-22 -62 44 66',
  koinobori: '-10 -106 70 112',
  sudare: '-32 -6 64 62',
  'toy-yarn': '-12 -20 40 24',
  'toy-jarashi': '-8 -54 40 58',
  'toy-temari': '-14 -22 28 26',
};

/** The footprint ring of a preview or a slot, in scene units (a little wider than the piece). */
export function itemWidth(id: string): number {
  const box = ITEM_VIEW[id]?.split(' ').map(Number);
  return box ? box[2] : 40;
}
