import { FULL_TREE, leafFor, MAX_LEAVES, TREE_BOX, treeGrowth, treeLeaves, treeScale } from '../kanjiTree';

const ids = (n: number) => Array.from({ length: n }, (_, i) => 0x4e00 + i * 7);

describe('treeGrowth', () => {
  it('grows on a log scale from a sapling to a full tree at FULL_TREE', () => {
    expect(treeGrowth(0)).toBe(0);
    expect(treeGrowth(5)).toBeGreaterThan(0.2);
    expect(treeGrowth(200)).toBeGreaterThan(treeGrowth(50));
    expect(treeGrowth(FULL_TREE)).toBe(1);
    expect(treeGrowth(5000)).toBe(1);
    expect(treeScale(0)).toBeLessThan(treeScale(1));
    expect(treeScale(1)).toBe(1);
  });
});

describe('leafFor', () => {
  it('gives a kanji the same leaf every time, inside the drawing', () => {
    const id = '水'.codePointAt(0)!;
    expect(leafFor(id)).toEqual(leafFor(id));
    for (const leaf of treeLeaves(ids(500))) {
      expect(leaf.x).toBeGreaterThan(0);
      expect(leaf.x).toBeLessThan(TREE_BOX.width);
      expect(leaf.y).toBeGreaterThan(0);
      expect(leaf.y).toBeLessThan(TREE_BOX.height);
    }
  });

  it('spreads leaves over the canopy, not in a clump', () => {
    const leaves = treeLeaves(ids(300));
    const left = leaves.filter((l) => l.x < 130).length;
    const right = leaves.filter((l) => l.x > 190).length;
    expect(left).toBeGreaterThan(60);
    expect(right).toBeGreaterThan(60);
  });
});

describe('treeLeaves', () => {
  it('only adds leaves as kanji are mastered: the old ones stay where they were', () => {
    const before = treeLeaves(ids(50));
    const after = treeLeaves(ids(80));
    for (const leaf of before) expect(after).toContainEqual(leaf);
  });

  it('draws at most MAX_LEAVES, back to front', () => {
    const leaves = treeLeaves(ids(2000));
    expect(leaves).toHaveLength(MAX_LEAVES);
    for (let i = 1; i < leaves.length; i += 1) expect(leaves[i].y).toBeGreaterThanOrEqual(leaves[i - 1].y);
  });
});
