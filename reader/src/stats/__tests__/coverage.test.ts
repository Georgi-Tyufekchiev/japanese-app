import { describe, expect, it } from 'vitest';

import type { WordTally } from '../../overlay/wordTally';
import { computeCoverage, shareAfterLearning } from '../coverage';

// Word 1 is known; 2, 3 and 4 are not. Occurrences: 1 → 6 (4 in a, 2 in b), 2 → 3, 3 → 1 (b), 4 → 10 (a).
const tally: WordTally = {
  '1': { a: 4, b: 2 },
  '2': { a: 1, b: 2 },
  '3': { b: 1 },
  '4': { a: 10 },
};
const known = (id: number) => id === 1;

describe('computeCoverage', () => {
  it('counts word occurrences, known and all, overall and per source', () => {
    const coverage = computeCoverage(tally, known);
    expect(coverage.lines).toBe(20);
    expect(coverage.known).toBe(6);
    expect(coverage.share).toBeCloseTo(0.3, 10);
    expect(coverage.bySource).toEqual([
      { source: 'a', lines: 15, known: 4 },
      { source: 'b', lines: 5, known: 2 },
    ]);
  });

  it('ranks the unknown words by what they would add, with the share after each', () => {
    const { gain } = computeCoverage(tally, known);
    expect(gain.map((g) => g.wordId)).toEqual([4, 2, 3]);
    expect(gain.map((g) => g.cumulative)).toEqual([0.8, 0.95, 1]);
  });

  it('answers "after learning N words", and caps N at what there is', () => {
    const coverage = computeCoverage(tally, known);
    expect(shareAfterLearning(coverage, 0)).toBeCloseTo(0.3, 10);
    expect(shareAfterLearning(coverage, 1)).toBeCloseTo(0.8, 10);
    expect(shareAfterLearning(coverage, 500)).toBe(1);
  });

  it('says nothing for an empty tally', () => {
    const coverage = computeCoverage({}, known);
    expect(coverage).toMatchObject({ lines: 0, known: 0, share: null, bySource: [], gain: [] });
    expect(shareAfterLearning(coverage, 10)).toBeNull();
  });

  it('keeps ties in a stable order', () => {
    const { gain } = computeCoverage({ '9': { a: 2 }, '5': { a: 2 } }, () => false);
    expect(gain.map((g) => g.wordId)).toEqual([5, 9]);
  });
});
