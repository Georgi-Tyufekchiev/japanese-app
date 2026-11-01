import { useMemo } from 'react';

import type { Season } from '@/utils/garden';
import {
  TREE_BRANCHES,
  TREE_PADS,
  TREE_ROOTS,
  TREE_TRUNK,
  leafPosition,
  padScale,
  treeGrowth,
  treeLeaves,
  trunkWidth,
} from '@/utils/kanjiTree';

import { fill, ink, stroke } from '../palette';
import { TREE_TRANSFORM } from '../treeHit';

const f1 = (n: number) => Math.round(n * 10) / 10;

/** A lobed cloud over a rounded base, like a pruned niwaki pad (ported from `cloud()` in docs/pc-garden-art/scene.dc.html). */
export function cloud(cx: number, cy: number, rx: number, ry: number): string {
  const left = cx - rx;
  const w = 2 * rx;
  const base = cy + ry * 0.45;
  let d = `M${f1(left)},${f1(base)}`;
  for (let i = 0; i < 4; i++) {
    const x0 = left + (w * i) / 4;
    const x1 = left + (w * (i + 1)) / 4;
    const peak = cy - ry * (i === 1 || i === 2 ? 1 : 0.72);
    d += ` C${f1(x0)},${f1(peak)} ${f1(x1)},${f1(peak)} ${f1(x1)},${f1(i === 3 ? base : cy - ry * 0.3)}`;
  }
  d += ` C${f1(cx + rx * 0.6)},${f1(base + ry * 0.6)} ${f1(cx - rx * 0.6)},${f1(base + ry * 0.6)} ${f1(left)},${f1(base)} Z`;
  return d;
}

/**
 * The kanji tree on the hill (docs/pc-garden.md 3.5): the shared niwaki geometry (`utils/kanjiTree.ts`), a cloud pad at
 * each branch end and one leaf per graduated kanji where `leafFor` puts it, as on the phone. `glowId` rings one leaf
 * (the grove pane's hovered cell). The pointer's leaf is found by the scroll (`treeHit.ts`), not by these shapes.
 */
export function KanjiTree({
  ids,
  season,
  glowId,
  newLeaves,
}: {
  ids: number[];
  season: Season;
  glowId: number | null;
  /** Kanji that graduated since the last visit: their leaf floats up to its place. */
  newLeaves: ReadonlySet<number>;
}) {
  const growth = treeGrowth(ids.length);
  const k = padScale(growth);
  const leaves = useMemo(() => treeLeaves(ids), [ids]);
  const pads = useMemo(
    () =>
      TREE_PADS.map(([cx, cy, rx, ry]) => ({
        shadow: cloud(cx + 2, cy + ry * k * 0.35, rx * k, ry * k),
        main: cloud(cx, cy, rx * k, ry * k),
        hi: cloud(cx - rx * k * 0.18, cy - ry * k * 0.18, rx * k * 0.58, ry * k * 0.5),
        cap: cloud(cx, cy - ry * k * 0.38, rx * k * 0.82, ry * k * 0.42),
      })),
    [k],
  );
  const grown = ids.length > 0;
  const tone = ['lv0', 'lv1', 'lv2'] as const;
  return (
    <g transform={TREE_TRANSFORM}>
      {TREE_ROOTS.map((d) => (
        <path key={d} d={d} style={stroke('trunk', 5)} />
      ))}
      {TREE_BRANCHES.map((b) => (
        <g key={b.d}>
          <path d={b.d} style={{ ...stroke('ink', b.width + 2.2) }} />
          <path d={b.d} style={stroke('trunk', b.width)} />
        </g>
      ))}
      <path d={TREE_TRUNK} style={stroke('ink', trunkWidth(growth) + 2.4)} />
      <path d={TREE_TRUNK} style={stroke('trunk', trunkWidth(growth))} />
      {grown &&
        pads.map((p, i) => (
          <g key={i}>
            <path d={p.shadow} style={{ ...fill('pad0'), opacity: 0.6 }} />
            <path d={p.main} style={{ ...fill('pad1'), ...ink(1.1) }} />
            <path d={p.hi} style={{ ...fill('pad2'), opacity: 0.55 }} />
          </g>
        ))}
      {leaves.map((leaf) => {
        const at = leafPosition(leaf, growth);
        const s = leaf.size;
        return (
          <ellipse
            key={leaf.kanjiId}
            cx={at.x}
            cy={at.y}
            rx={2.6 * s}
            ry={1.6 * s}
            transform={`rotate(${leaf.rotate} ${at.x} ${at.y})`}
            className={newLeaves.has(leaf.kanjiId) ? 'garden-leaf-new' : undefined}
            style={fill(tone[leaf.tone])}
          />
        );
      })}
      {glowId !== null &&
        leaves
          .filter((l) => l.kanjiId === glowId)
          .map((leaf) => {
            const at = leafPosition(leaf, growth);
            return <circle key="glow" cx={at.x} cy={at.y} r={7} className="garden-leaf-glow" />;
          })}
      {grown && season === 'winter' && pads.map((p, i) => <path key={i} d={p.cap} fill="#FFFFFF" />)}
    </g>
  );
}
