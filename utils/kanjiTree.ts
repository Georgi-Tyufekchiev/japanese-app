/**
 * The kanji tree (docs/garden.md 3.6): the grove drawn as one tree whose canopy fills in as kanji are mastered, one
 * leaf (or blossom) per mastered kanji. Each kanji's leaf has a fixed place, worked out from its id alone, so the
 * tree only ever grows; nothing is stored. Pure, so Onigi Reader draws the same tree.
 */

/** The drawing's box; the trunk stands at TREE_BASE and the tree is scaled around it as it grows. */
export const TREE_BOX = { width: 320, height: 300 };
export const TREE_BASE = { x: 160, y: 286 };

/** At this many mastered kanji the tree is fully grown. */
export const FULL_TREE = 1000;

/** Leaves drawn at most; past this the canopy is full anyway. */
export const MAX_LEAVES = 700;

/** How grown the tree is, 0 (a sapling) to 1, on a log scale: the first kanji show, and 1,000 is a full tree. */
export function treeGrowth(mastered: number): number {
  if (mastered <= 0) return 0;
  return Math.min(1, Math.log(1 + mastered) / Math.log(1 + FULL_TREE));
}

/** The tree's size, scaled around its base: a young tree is a smaller tree. */
export function treeScale(growth: number): number {
  return 0.42 + 0.58 * growth;
}

/** The trunk, root flares and branches of the full-grown tree; a branch shows once the tree is `from` grown. */
export const TREE_TRUNK = 'M151 286 C 153 252 148 222 156 192 C 160 174 158 160 160 146';
export const TREE_ROOTS = ['M136 288 C 145 284 150 278 152 268', 'M180 288 C 171 284 166 278 164 268'];
export const TREE_BRANCHES: { d: string; width: number; from: number }[] = [
  { d: 'M157 198 C 136 186 112 172 90 152', width: 7, from: 0 },
  { d: 'M157 188 C 182 174 206 162 228 148', width: 7, from: 0 },
  { d: 'M159 162 C 150 132 140 112 122 96', width: 5, from: 0.25 },
  { d: 'M159 158 C 172 130 186 110 204 96', width: 5, from: 0.25 },
  { d: 'M160 150 C 160 122 160 98 160 74', width: 5, from: 0.4 },
  { d: 'M110 166 C 96 160 80 154 62 152', width: 3, from: 0.5 },
  { d: 'M210 160 C 226 154 242 152 258 150', width: 3, from: 0.5 },
  { d: 'M140 118 C 132 102 128 90 126 76', width: 2.5, from: 0.65 },
  { d: 'M180 118 C 188 102 192 90 196 76', width: 2.5, from: 0.65 },
];

/** The full-grown canopy, a cloud of ellipses [cx, cy, rx, ry]; leaves are placed inside it. */
const CROWN: [number, number, number, number][] = [
  [160, 120, 126, 78],
  [92, 146, 64, 48],
  [228, 146, 64, 48],
  [160, 76, 86, 50],
  [116, 98, 60, 44],
  [204, 98, 60, 44],
];

function inCrown(x: number, y: number): boolean {
  return CROWN.some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1);
}

/** mulberry32: a small, well-spread generator, seeded per kanji so its leaf always lands in the same place. */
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

export interface Leaf {
  kanjiId: number;
  /** In the full-grown tree's coordinates (TREE_BOX). */
  x: number;
  y: number;
  rotate: number;
  size: number;
  /** Which of the season's three colours. */
  tone: 0 | 1 | 2;
}

/** A kanji's leaf: always the same place, size and colour for the same kanji. */
export function leafFor(kanjiId: number): Leaf {
  const next = random(kanjiId * 2654435761);
  const [minX, maxX, minY, maxY] = [28, 292, 24, 196];
  let x = 160;
  let y = 120;
  for (let i = 0; i < 40; i += 1) {
    const px = minX + next() * (maxX - minX);
    const py = minY + next() * (maxY - minY);
    if (inCrown(px, py)) {
      x = px;
      y = py;
      break;
    }
  }
  return {
    kanjiId,
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10,
    rotate: Math.round(next() * 80 - 40),
    size: Math.round((0.45 + next() * 0.3) * 100) / 100,
    tone: Math.floor(next() * 3) as 0 | 1 | 2,
  };
}

/** The leaves for the mastered kanji, at most MAX_LEAVES (the first by id), drawn back (top) to front. */
export function treeLeaves(kanjiIds: number[]): Leaf[] {
  return [...kanjiIds]
    .sort((a, b) => a - b)
    .slice(0, MAX_LEAVES)
    .map(leafFor)
    .sort((a, b) => a.y - b.y || a.kanjiId - b.kanjiId);
}
