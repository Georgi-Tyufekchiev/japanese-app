import { useMemo } from 'react';
import Svg, { Ellipse, G, Path } from 'react-native-svg';

import { gardenColors, SEASON_COLORS } from '@/constants/theme';
import { useTheme } from '@/hooks/useTheme';
import type { Season } from '@/utils/garden';
import { TREE_BASE, TREE_BOX, TREE_BRANCHES, TREE_ROOTS, TREE_TRUNK, treeGrowth, treeLeaves, treeScale } from '@/utils/kanjiTree';

const MAPLE_LEAF = 'M0 -9 L2 -4 L7 -6 L5 -1 L9 1 L4 3 L5 8 L0 5 L-5 8 L-4 3 L-9 1 L-5 -1 L-7 -6 L-2 -4 Z';

/** A five-petal blossom (sakura, plum) as one path, so hundreds of them stay cheap to draw. */
const BLOSSOM = [0, 72, 144, 216, 288]
  .map((deg) => {
    const rad = (deg * Math.PI) / 180;
    const cx = Math.sin(rad) * 4.2;
    const cy = -Math.cos(rad) * 4.2;
    const r = 3.6;
    return `M${(cx - r).toFixed(2)} ${cy.toFixed(2)} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;
  })
  .join(' ');

interface KanjiTreeProps {
  /** The mastered (graduated) kanji: one leaf each. */
  kanjiIds: number[];
  season: Season;
  /** Width in points; the height follows the drawing's proportions. */
  width: number;
}

/**
 * The kanji tree (docs/garden.md 3.6, utils/kanjiTree.ts): a brush-stroke trunk and branches, and one leaf per
 * mastered kanji, each always in the same place. It grows from a sapling to a full tree at 1,000 kanji; the leaves
 * are the season's (sakura, green maple, red maple, plum blossoms on snowy branches).
 */
export function KanjiTree({ kanjiIds, season, width }: KanjiTreeProps) {
  const { isDark } = useTheme();
  const p = gardenColors(isDark);
  const growth = treeGrowth(kanjiIds.length);
  const scale = treeScale(growth);
  const key = kanjiIds.join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the ids' text is the dependency
  const leaves = useMemo(() => treeLeaves(kanjiIds), [key]);
  const colors = SEASON_COLORS[season].sprig;
  const shape = season === 'spring' || season === 'winter' ? BLOSSOM : MAPLE_LEAF;
  // Leaves shrink less than the tree, so a young tree's few leaves still read as leaves.
  const leafScale = 1 / Math.sqrt(scale);
  const branches = TREE_BRANCHES.filter((b) => b.from <= growth);
  const { x: bx, y: by } = TREE_BASE;

  return (
    <Svg
      width={width}
      height={(width * TREE_BOX.height) / TREE_BOX.width}
      viewBox={`0 0 ${TREE_BOX.width} ${TREE_BOX.height}`}
      accessibilityLabel={`Your kanji tree: ${kanjiIds.length} mastered kanji, one leaf each`}
    >
      <Ellipse cx={bx} cy={by + 2} rx={30 + 90 * scale} ry={7} fill={p.potSoil} opacity={0.35} />
      <G transform={`translate(${bx} ${by}) scale(${scale}) translate(${-bx} ${-by})`}>
        {TREE_ROOTS.map((d) => (
          <Path key={d} d={d} stroke={p.bark} strokeWidth={5} fill="none" strokeLinecap="round" />
        ))}
        <Path d={TREE_TRUNK} stroke={p.bark} strokeWidth={14} fill="none" strokeLinecap="round" />
        {branches.map((b) => (
          <Path key={b.d} d={b.d} stroke={p.bark} strokeWidth={b.width} fill="none" strokeLinecap="round" />
        ))}
        {season === 'winter'
          ? branches.map((b) => (
              <Path
                key={`snow-${b.d}`}
                d={b.d}
                stroke={p.catFur}
                strokeWidth={Math.max(1.5, b.width * 0.45)}
                fill="none"
                strokeLinecap="round"
                transform="translate(0 -2.5)"
                opacity={0.9}
              />
            ))
          : null}
        {leaves.map((leaf) => (
          <Path
            key={leaf.kanjiId}
            d={shape}
            fill={colors[leaf.tone]}
            opacity={0.92}
            transform={`translate(${leaf.x} ${leaf.y}) rotate(${leaf.rotate}) scale(${(leaf.size * leafScale).toFixed(3)})`}
          />
        ))}
      </G>
    </Svg>
  );
}
