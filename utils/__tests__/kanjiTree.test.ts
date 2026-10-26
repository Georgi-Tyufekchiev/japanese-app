import {
  FULL_TREE,
  leafFor,
  leafPosition,
  MAX_LEAVES,
  padScale,
  TREE_BOX,
  TREE_PADS,
  treeGrowth,
  treeLeaves,
  trunkWidth,
} from '../kanjiTree';

const ids = (n: number) => Array.from({ length: n }, (_, i) => 0x4e00 + i * 7);

describe('treeGrowth', () => {
  it('grows on a log scale from bare to a full tree at FULL_TREE', () => {
    expect(treeGrowth(0)).toBe(0);
    expect(treeGrowth(5)).toBeGreaterThan(0.2);
    expect(treeGrowth(200)).toBeGreaterThan(treeGrowth(50));
    expect(treeGrowth(FULL_TREE)).toBe(1);
    expect(treeGrowth(5000)).toBe(1);
    expect(padScale(1)).toBe(1);
    expect(padScale(0)).toBeLessThan(padScale(0.5));
    expect(trunkWidth(1)).toBeGreaterThan(trunkWidth(0));
  });
});

describe('leafFor', () => {
  it('gives a kanji the same leaf every time, on a pad, inside the drawing', () => {
    const id = '水'.codePointAt(0)!;
    expect(leafFor(id)).toEqual(leafFor(id));
    for (const leaf of treeLeaves(ids(500))) {
      expect(leaf.pad).toBeGreaterThanOrEqual(0);
      expect(leaf.pad).toBeLessThan(TREE_PADS.length);
      expect(Math.hypot(leaf.u, leaf.v)).toBeLessThanOrEqual(0.9);
      for (const growth of [0.1, 0.5, 1]) {
        const { x, y } = leafPosition(leaf, growth);
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(TREE_BOX.width);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(TREE_BOX.height);
      }
    }
  });

  it('spreads leaves over every pad, the big ones most', () => {
    const counts = TREE_PADS.map(() => 0);
    for (const leaf of treeLeaves(ids(700))) counts[leaf.pad] += 1;
    for (const count of counts) expect(count).toBeGreaterThan(10);
    expect(counts[0]).toBeGreaterThan(counts[6]);
  });
});

describe('treeLeaves', () => {
  it('only adds leaves as kanji are mastered: the old ones keep their pad and place', () => {
    const before = treeLeaves(ids(50));
    const after = treeLeaves(ids(80));
    for (const leaf of before) expect(after).toContainEqual(leaf);
  });

  it('draws at most MAX_LEAVES', () => {
    expect(treeLeaves(ids(2000))).toHaveLength(MAX_LEAVES);
  });
});
