import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { gardenColors, yardGround, type GardenColors } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import { YARD_SCENES, type Gift, type Season, type YardScene } from '@/utils/garden';
import { TREE_BOX } from '@/utils/kanjiTree';

import { Yuki, Tanuki, Toro } from './Gifts';
import { TreeShape } from './KanjiTree';

/** The yard's box: the tree's box with room on both sides for the season's scene and the yard gifts. */
const WIDTH = 480;
const HEIGHT = TREE_BOX.height;
const TREE_X = (WIDTH - TREE_BOX.width) / 2;

/** A seeded generator, so the grass and the fallen leaves are the same every time. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Grass tufts (or snow drifts) and fallen petals or leaves on the ground: [x, y, size or rotation]. */
const TUFTS: [number, number, number][] = (() => {
  const next = random(7);
  const out: [number, number, number][] = [];
  for (let i = 0; i < 26; i += 1) {
    const x = 8 + next() * (WIDTH - 16);
    const y = 286 + next() * 10;
    const size = 5 + next() * 6;
    if (x < 200 || x > 280) out.push([x, y, size]);
  }
  return out;
})();
const FALLEN: [number, number, number][] = (() => {
  const next = random(11);
  return Array.from({ length: 18 }, () => [10 + next() * (WIDTH - 20), 285 + next() * 12, next() * 60 - 30] as [number, number, number]);
})();
const PILE: [number, number, number][] = (() => {
  const next = random(13);
  return Array.from({ length: 90 }, () => {
    const a = next() * Math.PI;
    const r = Math.sqrt(next());
    return [Math.cos(a) * 56 * r, -Math.sin(a) * 38 * r, next() * 160 - 80] as [number, number, number];
  });
})();
const FIREFLIES: [number, number][] = [
  [40, 210],
  [120, 150],
  [390, 120],
  [430, 200],
  [70, 120],
  [340, 230],
  [455, 150],
];

const AUTUMN = ['#E5484D', '#F06A2B', '#FFB224', '#C93A3F', '#E5603A'];
const PETALS = ['#F9D3DA', '#F4B6C2', '#FFF4F6'];

function Ground({ season, isDark }: { season: Season; isDark: boolean }) {
  const g = yardGround(isDark, season);
  return (
    <G>
      <Path d={`M0 ${HEIGHT} L0 282 C 90 272 180 276 240 278 C 300 280 390 272 ${WIDTH} 280 L${WIDTH} ${HEIGHT} Z`} fill={g.soil} />
      <Path
        d={`M0 284 C 90 274 180 278 240 280 C 300 282 390 274 ${WIDTH} 282 L${WIDTH} 288 C 390 281 300 288 240 287 C 180 285 90 281 0 290 Z`}
        fill={g.top}
      />
      {TUFTS.map(([x, y, size]) =>
        season === 'winter' ? (
          <Ellipse key={`${x}`} cx={x} cy={y - 2} rx={size} ry={2} fill={g.tuft} opacity={0.8} />
        ) : (
          <Path key={`${x}`} d={`M${x} ${y} l-2.5 -6 M${x} ${y} l0.5 -8 M${x} ${y} l3 -5.5`} stroke={g.tuft} strokeWidth={1.4} strokeLinecap="round" />
        ),
      )}
      {season === 'autumn' || season === 'spring'
        ? FALLEN.map(([x, y, rotate], i) => (
            <Ellipse
              key={`${x}`}
              cx={0}
              cy={0}
              rx={2.4}
              ry={1.4}
              fill={(season === 'autumn' ? AUTUMN : PETALS)[i % 3]}
              transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rotate.toFixed(0)})`}
            />
          ))
        : null}
    </G>
  );
}

/** Autumn: a pile of fallen leaves and a bamboo rake (熊手). */
function LeafPile() {
  return (
    <G>
      <Path d="M-58 0 C -50 -26 -20 -40 2 -40 C 26 -40 52 -24 60 0 Z" fill="#8E2A2E" />
      {PILE.map(([x, y, rotate], i) => (
        <Ellipse
          key={i}
          cx={0}
          cy={0}
          rx={3.4}
          ry={2}
          fill={AUTUMN[i % 5]}
          transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rotate.toFixed(0)})`}
        />
      ))}
      {/* The rake leans on the pile, its fan of tines on the ground (tines up read as a little tree). */}
      <Path d="M60 -12 L22 -74" stroke="#B89B72" strokeWidth={3} strokeLinecap="round" />
      <Path
        d="M60 -12 C 52 -6 46 -2 42 2 M60 -12 C 55 -5 52 -1 50 3 M60 -12 C 59 -5 58 -1 58 3 M60 -12 C 63 -5 65 -1 66 3 M60 -12 C 67 -6 71 -2 74 2"
        stroke="#B89B72"
        strokeWidth={1.7}
        fill="none"
        strokeLinecap="round"
      />
      <Path d="M47 -4 Q 60 -9 72 -4" stroke="#8A6A48" strokeWidth={1.6} fill="none" strokeLinecap="round" />
    </G>
  );
}

/** Winter: a snowman (雪だるま) with a red bucket hat, a scarf and twig arms. */
function Snowman({ p }: { p: GardenColors }) {
  return (
    <G>
      <Ellipse cx={0} cy={-1} rx={30} ry={5} fill="#B8C4CC" opacity={0.6} />
      <Circle cx={0} cy={-24} r={25} fill="#F7F9FA" stroke="#C9D3DA" strokeWidth={1.2} />
      <Circle cx={0} cy={-62} r={18} fill="#F7F9FA" stroke="#C9D3DA" strokeWidth={1.2} />
      <Path d="M-12 -79 L-9 -95 L9 -95 L12 -79 Z" fill={p.red} />
      <Ellipse cx={0} cy={-79} rx={13} ry={3} fill="#C93A3F" />
      <Circle cx={-6} cy={-64} r={2.2} fill={p.catInk} />
      <Circle cx={6} cy={-64} r={2.2} fill={p.catInk} />
      <Path d="M-5 -55 q5 3.5 10 0" stroke={p.catInk} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <Path d="M-17 -47 q17 7 34 0 l0 6 q-17 7 -34 0 Z" fill="#3E63DD" />
      <Path d="M9 -42 l4 16 l7 -2 l-4 -15 Z" fill="#3E63DD" />
      <Path d="M-24 -32 L-46 -46 M-38 -41 L-43 -52 M24 -32 L46 -44 M38 -39 L44 -50" stroke="#8A6A48" strokeWidth={2.2} strokeLinecap="round" />
      <Circle cx={0} cy={-30} r={2} fill={p.catInk} />
      <Circle cx={0} cy={-19} r={2} fill={p.catInk} />
    </G>
  );
}

/** Spring: a hanami mat (緋毛氈) with three-colour dango and a cup of tea. */
function Hanami({ p }: { p: GardenColors }) {
  return (
    <G>
      <Path d="M-62 0 L-46 -20 L62 -20 L46 0 Z" fill="#C93A3F" />
      <Path d="M-62 0 L46 0 L46 3 L-62 3 Z" fill="#8E2A2E" />
      <Ellipse cx={-14} cy={-10} rx={16} ry={4.5} fill="#F3EEE6" />
      <Path d="M-30 -10 L2 -10" stroke="#B89B72" strokeWidth={1.4} />
      <Circle cx={-24} cy={-12} r={4.2} fill="#F4B6C2" />
      <Circle cx={-15} cy={-12} r={4.2} fill="#FFFFFF" />
      <Circle cx={-6} cy={-12} r={4.2} fill="#7FBF6A" />
      <Path d="M20 -18 L32 -18 L31 -7 L21 -7 Z" fill="#7E9C7A" stroke={p.catInk} strokeWidth={0.8} />
      <Ellipse cx={26} cy={-18} rx={6} ry={1.4} fill={p.leaf} />
    </G>
  );
}

/** Summer: morning glories (朝顔) up a bamboo pole and a slice of watermelon. */
function Asagao({ p }: { p: GardenColors }) {
  const flowers: [number, number, string][] = [
    [-7, -70, '#5B7CF0'],
    [9, -50, '#B78AF0'],
    [-9, -32, '#5B7CF0'],
    [7, -90, '#E89AAB'],
  ];
  return (
    <G>
      <Path d="M0 0 L0 -108" stroke="#B89B72" strokeWidth={3} strokeLinecap="round" />
      <Path d="M0 -8 C 10 -20 -10 -32 0 -44 C 10 -56 -10 -68 0 -80 C 10 -92 -6 -100 2 -106" stroke={p.leaf} strokeWidth={1.6} fill="none" />
      {flowers.map(([x, y, color]) => (
        <G key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${x > 0 ? 20 : -20}) scale(1.35)`}>
          <Ellipse cx={x > 0 ? 6 : -6} cy={9} rx={4} ry={2.4} fill={p.leaf} />
          <Path d="M0 0 l-7 -6 a8 8 0 0 1 14 0 Z" fill={color} />
          <Circle cx={0} cy={-4} r={1.8} fill="#FFFFFF" opacity={0.8} />
        </G>
      ))}
      <G transform="translate(-44 -2)">
        <Path d="M-16 0 A16 16 0 0 1 16 0 Z" fill={p.red} />
        <Path d="M-16 0 A16 16 0 0 1 16 0" stroke={p.leaf} strokeWidth={3} fill="none" />
        <Circle cx={-6} cy={-6} r={1.1} fill={p.catInk} />
        <Circle cx={0} cy={-9} r={1.1} fill={p.catInk} />
        <Circle cx={6} cy={-6} r={1.1} fill={p.catInk} />
      </G>
    </G>
  );
}

/** Where the season's scene stands, and where Yuki plays with it (x, y, facing left). */
const SCENE_AT: Record<YardScene, { scene: [number, number]; yuki: [number, number] }> = {
  hanami: { scene: [380, 292], yuki: [415, 276] },
  asagao: { scene: [425, 292], yuki: [335, 293] },
  leafPile: { scene: [380, 292], yuki: [330, 293] },
  snowman: { scene: [392, 292], yuki: [340, 293] },
};

interface YardProps {
  /** The mastered (graduated) kanji: one leaf each on the tree. */
  kanjiIds: number[];
  season: Season;
  /** The gifts Tama has brought home; the yard shows its own (lantern, tanuki) and Yuki. */
  gifts: Gift[];
  /** Width in points; the height follows the yard's proportions. */
  width: number;
}

/**
 * The yard around the kanji tree (docs/garden.md 3.7): grass (or snow) with fallen petals or leaves, the season's
 * scene (hanami, morning glories, a leaf pile, a snowman), the yard gifts Tama brought, and Yuki playing.
 */
export function Yard({ kanjiIds, season, gifts, width }: YardProps) {
  const { isDark } = useTheme();
  const p = gardenColors(isDark);
  const scene = YARD_SCENES[season];
  const at = SCENE_AT[scene];
  return (
    <Svg
      width={width}
      height={(width * HEIGHT) / WIDTH}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      accessibilityLabel={`Your kanji tree: ${kanjiIds.length} mastered kanji, one leaf each`}
    >
      <Ground season={season} isDark={isDark} />
      {season === 'summer'
        ? FIREFLIES.map(([x, y]) => (
            <G key={`${x}-${y}`}>
              <Circle cx={x} cy={y} r={7} fill="#D6F27A" opacity={isDark ? 0.18 : 0.3} />
              <Circle cx={x} cy={y} r={2} fill={isDark ? '#E8FF9A' : '#9BB830'} />
            </G>
          ))
        : null}
      {gifts.includes('toro') ? (
        <G transform="translate(40 290)">
          <Toro p={p} lit={isDark} />
        </G>
      ) : null}
      <G transform={`translate(${TREE_X} 0)`}>
        <TreeShape kanjiIds={kanjiIds} season={season} />
      </G>
      {gifts.includes('tanuki') ? (
        <G transform="translate(118 292)">
          <Tanuki p={p} />
        </G>
      ) : null}
      <G transform={`translate(${at.scene[0]} ${at.scene[1]})`}>
        {scene === 'hanami' ? <Hanami p={p} /> : null}
        {scene === 'asagao' ? <Asagao p={p} /> : null}
        {scene === 'leafPile' ? <LeafPile /> : null}
        {scene === 'snowman' ? <Snowman p={p} /> : null}
      </G>
      {gifts.includes('yuki') ? (
        <G transform={`translate(${at.yuki[0]} ${at.yuki[1]}) scale(-1 1)`}>
          <Yuki p={p} />
        </G>
      ) : null}
    </Svg>
  );
}
