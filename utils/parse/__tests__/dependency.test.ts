import { bestHeadFinalTree } from '@/utils/parse/dependency';

/** Every head-final projective tree over n phrases (each phrase but the last depends on one to its right, no crossing). */
function allTrees(n: number): number[][] {
  const out: number[][] = [];
  const heads = new Array<number>(n).fill(-1);
  const crosses = (i: number, k: number) => {
    for (let j = 0; j < i; j += 1) if (heads[j] > i && heads[j] < k) return true;
    return false;
  };
  const go = (i: number) => {
    if (i === n - 1) {
      out.push([...heads]);
      return;
    }
    for (let k = i + 1; k < n; k += 1) {
      if (crosses(i, k)) continue;
      heads[i] = k;
      go(i + 1);
    }
    heads[i] = -1;
  };
  if (n > 0) go(0);
  return out;
}

const seeded = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};

describe('bestHeadFinalTree', () => {
  it('finds the best tree, as trying them all does', () => {
    const random = seeded(7);
    for (let n = 1; n <= 7; n += 1) {
      for (let trial = 0; trial < 20; trial += 1) {
        const scores = Array.from({ length: n }, () => Array.from({ length: n }, () => Math.round(random() * 20 - 10)));
        const score = (heads: number[]) => heads.reduce((sum, k, i) => (k < 0 ? sum : sum + scores[i][k]), 0);
        const best = Math.max(...allTrees(n).map(score));
        const found = bestHeadFinalTree(n, (i, k) => scores[i][k]);
        expect(allTrees(n).some((t) => t.join() === found.join())).toBe(true);
        expect(score(found)).toBe(best);
      }
    }
  });

  it('gives every phrase but the last a head to its right', () => {
    expect(bestHeadFinalTree(0, () => 0)).toEqual([]);
    expect(bestHeadFinalTree(1, () => 0)).toEqual([-1]);
    // Each phrase prefers the next one: a chain.
    expect(bestHeadFinalTree(4, (i, k) => (k === i + 1 ? 1 : 0))).toEqual([1, 2, 3, -1]);
    // Everything prefers the last: a star.
    expect(bestHeadFinalTree(4, (_, k) => (k === 3 ? 1 : 0))).toEqual([3, 3, 3, -1]);
  });
});
