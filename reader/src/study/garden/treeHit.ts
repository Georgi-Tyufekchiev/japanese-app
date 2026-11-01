import { leafPosition, treeGrowth, treeLeaves, TREE_BOX, type Leaf } from '@/utils/kanjiTree';

/**
 * Where the kanji tree stands on the hill and where each leaf is, so the pointer can find the leaf under it
 * (docs/pc-garden.md 3.5). The tree's own coordinates are `utils/kanjiTree.ts`'s box; here it is scaled up a little
 * and its trunk set on the hill (zone coordinates, the zone's x added by the caller).
 */
export const TREE_SCALE = 0.8;
/** The trunk's foot in the tree's box, and where it stands in the hill zone. */
const TRUNK_FOOT = { x: 156, y: 292 };
export const TREE_BASE = { x: 170, y: 502 };

/** The SVG transform that puts the tree's box on the hill. */
export const TREE_TRANSFORM = `translate(${TREE_BASE.x - TRUNK_FOOT.x * TREE_SCALE},${TREE_BASE.y - TRUNK_FOOT.y * TREE_SCALE}) scale(${TREE_SCALE})`;

export const treePoint = (x: number, y: number) => ({
  x: TREE_BASE.x + (x - TRUNK_FOOT.x) * TREE_SCALE,
  y: TREE_BASE.y + (y - TRUNK_FOOT.y) * TREE_SCALE,
});

export interface PlacedLeaf {
  leaf: Leaf;
  /** Zone coordinates. */
  x: number;
  y: number;
}

/** Every leaf of the mastered kanji ids, in zone coordinates (the box's size is not needed, only the scale). */
export function placeLeaves(kanjiIds: number[]): PlacedLeaf[] {
  const growth = treeGrowth(kanjiIds.length);
  return treeLeaves(kanjiIds).map((leaf) => {
    const at = leafPosition(leaf, growth);
    return { leaf, ...treePoint(at.x, at.y) };
  });
}

/** The leaf nearest to (x, y) within `radius`, or null. */
export function nearestLeaf(leaves: PlacedLeaf[], x: number, y: number, radius: number): PlacedLeaf | null {
  let best: PlacedLeaf | null = null;
  let bestD = radius * radius;
  for (const placed of leaves) {
    const d = (placed.x - x) ** 2 + (placed.y - y) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = placed;
    }
  }
  return best;
}

export { TREE_BOX };
