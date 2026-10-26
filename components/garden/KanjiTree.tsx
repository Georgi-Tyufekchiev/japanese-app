import { useMemo } from 'react';
import Svg, { Ellipse, G, Path } from 'react-native-svg';

import { gardenColors, SEASON_COLORS } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Season } from '@/utils/garden';
import {
  leafPosition,
  padScale,
  TREE_BOX,
  TREE_BRANCHES,
  TREE_PADS,
  TREE_ROOTS,
  TREE_TRUNK,
  treeGrowth,
  treeLeaves,
  trunkWidth,
} from '@/utils/kanjiTree';

/** A five-petal blossom (sakura, plum) as one path, so hundreds of them stay cheap to draw. */
const BLOSSOM = [0, 72, 144, 216, 288]
  .map((deg) => {
    const rad = (deg * Math.PI) / 180;
    const cx = Math.sin(rad) * 2.2;
    const cy = -Math.cos(rad) * 2.2;
    const r = 1.9;
    return `M${(cx - r).toFixed(2)} ${cy.toFixed(2)} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;
  })
  .join(' ');

/** One cloud pad: a soft shadow under three lobes and a highlight; a snow cap in winter. */
function Pad({ cx, cy, rx, ry, colors, snow }: { cx: number; cy: number; rx: number; ry: number; colors: readonly string[]; snow: string | null }) {
  const [shadow, main, light] = colors;
  return (
    <G>
      <Ellipse cx={cx} cy={cy + ry * 0.32} rx={rx * 0.96} ry={ry * 0.72} fill={shadow} />
      <Ellipse cx={cx - rx * 0.48} cy={cy + ry * 0.08} rx={rx * 0.56} ry={ry * 0.78} fill={main} />
      <Ellipse cx={cx + rx * 0.48} cy={cy + ry * 0.08} rx={rx * 0.56} ry={ry * 0.78} fill={main} />
      <Ellipse cx={cx + rx * 0.06} cy={cy - ry * 0.22} rx={rx * 0.62} ry={ry * 0.78} fill={main} />
      <Ellipse cx={cx - rx * 0.2} cy={cy - ry * 0.42} rx={rx * 0.42} ry={ry * 0.32} fill={light} opacity={0.6} />
      {snow ? <Ellipse cx={cx + rx * 0.04} cy={cy - ry * 0.7} rx={rx * 0.7} ry={ry * 0.28} fill={snow} opacity={0.92} /> : null}
    </G>
  );
}

interface KanjiTreeProps {
  /** The mastered (graduated) kanji: one leaf each. */
  kanjiIds: number[];
  season: Season;
  /** Width in points; the height follows the drawing's proportions. */
  width: number;
}

/**
 * The kanji tree (docs/garden.md 3.6, utils/kanjiTree.ts): a garden tree with a tapering trunk and cloud pads of
 * foliage, one leaf (or blossom) per mastered kanji on the pads, each always in the same place. The pads and trunk
 * fill out from the first mastered kanji to a full tree at 1,000, in the season's colours (sakura, summer green,
 * momiji, a snowy pine with plum blossoms).
 */
export function KanjiTree({ kanjiIds, season, width }: KanjiTreeProps) {
  const { isDark } = useTheme();
  const p = gardenColors(isDark);
  const colors = SEASON_COLORS[season];
  const mastered = kanjiIds.length;
  const growth = treeGrowth(mastered);
  const k = padScale(growth);
  const key = kanjiIds.join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the ids' text is the dependency
  const leaves = useMemo(() => treeLeaves(kanjiIds), [key]);
  const blossoms = season === 'spring' || season === 'winter';
  const snow = season === 'winter' ? p.catFur : null;

  return (
    <Svg
      width={width}
      height={(width * TREE_BOX.height) / TREE_BOX.width}
      viewBox={`0 0 ${TREE_BOX.width} ${TREE_BOX.height}`}
      accessibilityLabel={`Your kanji tree: ${mastered} mastered kanji, one leaf each`}
    >
      <Ellipse cx={160} cy={293} rx={110} ry={6} fill={p.potSoil} opacity={0.35} />
      {TREE_ROOTS.map((d) => (
        <Path key={d} d={d} stroke={p.bark} strokeWidth={4 + 2 * growth} fill="none" strokeLinecap="round" />
      ))}
      <Path d={TREE_TRUNK} stroke={p.bark} strokeWidth={trunkWidth(growth)} fill="none" strokeLinecap="round" />
      {TREE_BRANCHES.map((b) => (
        <Path key={b.d} d={b.d} stroke={p.bark} strokeWidth={b.width * (0.75 + 0.35 * growth)} fill="none" strokeLinecap="round" />
      ))}
      {mastered > 0
        ? TREE_PADS.map(([cx, cy, rx, ry]) => (
            <Pad key={`${cx}-${cy}`} cx={cx} cy={cy} rx={rx * k} ry={ry * k} colors={colors.pad} snow={snow} />
          ))
        : null}
      {leaves.map((leaf) => {
        const { x, y } = leafPosition(leaf, growth);
        const fill = colors.leaves[leaf.tone];
        return blossoms ? (
          <Path key={leaf.kanjiId} d={BLOSSOM} fill={fill} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${leaf.size})`} />
        ) : (
          <Ellipse
            key={leaf.kanjiId}
            cx={0}
            cy={0}
            rx={2.6 * leaf.size}
            ry={1.6 * leaf.size}
            fill={fill}
            transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${leaf.rotate})`}
          />
        );
      })}
    </Svg>
  );
}
