/**
 * The kanji tree (docs/garden.md 3.6): the grove drawn as one garden tree (niwaki), with cloud-shaped pads of foliage
 * at its branch ends, and one leaf (or blossom) per mastered kanji on the pads. Each kanji's leaf has a fixed pad and
 * place on it, worked out from its id alone, so the tree only ever fills in; nothing is stored. Pure, so Onigi Reader
 * draws the same tree.
 */

/** The drawing's box; the tree always fills it, and grows by its trunk, pads and leaves rather than its size. */
export const TREE_BOX = { width: 320, height: 300 };

/** At this many mastered kanji the tree is full. */
export const FULL_TREE = 1000;

/** Leaves drawn at most; past this the pads are covered anyway. */
export const MAX_LEAVES = 700;

/** How grown the tree is, 0 (bare) to 1, on a log scale: the first kanji show, and 1,000 is a full tree. */
export function treeGrowth(mastered: number): number {
  if (mastered <= 0) return 0;
  return Math.min(1, Math.log(1 + mastered) / Math.log(1 + FULL_TREE));
}

/** The pads' size as the tree grows: small tufts at first, full clouds at 1,000. */
export function padScale(growth: number): number {
  return 0.5 + 0.5 * growth;
}

/** The trunk's width as the tree grows. */
export function trunkWidth(growth: number): number {
  return 9 + 9 * growth;
}

export const TREE_TRUNK = 'M156 292 C 158 260 150 232 158 200 C 162 184 158 166 160 140';
export const TREE_ROOTS = ['M138 294 C 147 290 152 284 154 274', 'M182 294 C 172 290 167 284 165 274'];
export const TREE_BRANCHES: { d: string; width: number }[] = [
  { d: 'M158 210 C 136 196 112 180 88 162', width: 7 },
  { d: 'M159 198 C 184 184 208 172 232 158', width: 7 },
  { d: 'M160 168 C 150 140 138 120 120 104', width: 5 },
  { d: 'M160 162 C 172 136 186 118 204 104', width: 5 },
  { d: 'M160 150 C 160 124 160 100 160 80', width: 5 },
  { d: 'M112 180 C 96 174 78 170 58 168', width: 3 },
  { d: 'M212 174 C 228 168 246 166 264 164', width: 3 },
];

/** The cloud pads at the branch ends, [cx, cy, rx, ry] at full size; the first one crowns the trunk. */
export const TREE_PADS: [number, number, number, number][] = [
  [160, 128, 50, 26],
  [86, 154, 48, 24],
  [234, 150, 48, 24],
  [120, 98, 42, 22],
  [204, 98, 42, 22],
  [160, 70, 46, 26],
  [54, 166, 30, 16],
  [268, 162, 30, 16],
];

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
  /** The pad it sits on (index into TREE_PADS). */
  pad: number;
  /** Where on the pad, in the pad's unit ellipse (−1…1); scaled with the pad as it grows. */
  u: number;
  v: number;
  rotate: number;
  size: number;
  /** Which of the season's three leaf colours. */
  tone: 0 | 1 | 2;
}

/** A kanji's leaf: always the same pad, place, size and colour for the same kanji. */
export function leafFor(kanjiId: number): Leaf {
  const next = random(kanjiId * 2654435761);
  // Bigger pads hold more leaves: pick a pad by its area.
  const areas = TREE_PADS.map(([, , rx, ry]) => rx * ry);
  let pick = next() * areas.reduce((a, b) => a + b, 0);
  let pad = 0;
  while (pick > areas[pad] && pad < areas.length - 1) {
    pick -= areas[pad];
    pad += 1;
  }
  // Spread evenly over the pad, a little inside its edge.
  const r = Math.sqrt(next()) * 0.88;
  const angle = next() * Math.PI * 2;
  return {
    kanjiId,
    pad,
    u: Math.round(Math.cos(angle) * r * 1000) / 1000,
    v: Math.round(Math.sin(angle) * r * 1000) / 1000,
    rotate: Math.round(next() * 80 - 40),
    size: Math.round((0.8 + next() * 0.5) * 100) / 100,
    tone: Math.floor(next() * 3) as 0 | 1 | 2,
  };
}

/** Where a leaf is drawn for the tree's growth, in TREE_BOX coordinates. */
export function leafPosition(leaf: Leaf, growth: number): { x: number; y: number } {
  const [cx, cy, rx, ry] = TREE_PADS[leaf.pad];
  const k = padScale(growth);
  return { x: cx + leaf.u * rx * k, y: cy + leaf.v * ry * k };
}

/** The leaves for the mastered kanji, at most MAX_LEAVES (the first by id), drawn back (top) to front. */
export function treeLeaves(kanjiIds: number[]): Leaf[] {
  return [...kanjiIds]
    .sort((a, b) => a - b)
    .slice(0, MAX_LEAVES)
    .map(leafFor)
    .sort((a, b) => TREE_PADS[a.pad][1] + a.v * TREE_PADS[a.pad][3] - (TREE_PADS[b.pad][1] + b.v * TREE_PADS[b.pad][3]) || a.kanjiId - b.kanjiId);
}
