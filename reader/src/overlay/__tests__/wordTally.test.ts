import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { Piece } from '@/utils/sentence';

import { addTrack, rankTally, tallyScore } from '../wordTally';

const piece = (id: number): Piece =>
  ({ kind: 'word', text: String(id), start: 0, furigana: [], match: { word: { id }, steps: [] }, alternatives: [] }) as unknown as Piece;
const line = (...ids: number[]) => ({ text: '', kanji: {}, pieces: ids.map(piece) }) as SentenceBreakdown;

describe('the word tally (Next to learn)', () => {
  it('counts the lines a word comes up in per source, once per line, and a track counted again replaces itself', () => {
    let tally = addTrack({}, 'youtube:a', [line(1, 1, 2), line(1), null]);
    expect(tally).toEqual({ 1: { 'youtube:a': 2 }, 2: { 'youtube:a': 1 } });
    tally = addTrack(tally, 'youtube:a', [line(1)]);
    expect(tally[1]).toEqual({ 'youtube:a': 1 });
    tally = addTrack(tally, 'song:b', [line(2)]);
    expect(tally[2]).toEqual({ 'youtube:a': 1, 'song:b': 1 });
  });

  it('ranks words met in more sources first, then by lines, keeping only the ones asked for', () => {
    const tally = { 1: { a: 9 }, 2: { a: 1, b: 1 }, 3: { a: 3 }, 4: { a: 1, b: 1, c: 1 } };
    expect(tallyScore(tally[2])).toBeGreaterThan(tallyScore(tally[1]));
    expect(rankTally(tally, (id) => id !== 4, 10).map((r) => r.wordId)).toEqual([2, 1, 3]);
    expect(rankTally(tally, () => true, 2)).toEqual([
      { wordId: 4, sources: 3, lines: 3 },
      { wordId: 2, sources: 2, lines: 2 },
    ]);
  });
});
