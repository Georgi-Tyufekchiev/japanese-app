import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const stored: Record<string, unknown> = {};
vi.mock('wxt/browser', () => ({
  browser: { storage: { local: { get: async (key: string) => ({ [key]: stored[key] }), set: async (items: Record<string, unknown>) => void Object.assign(stored, items) } } },
}));

import { breakDownTexts, type SentenceBreakdown } from '@/services/db/breakdown';
import { getDatabase, setDatabase } from '@/services/db/connection';

import { engineDatabase } from '../../db/engine';
import { openTestConnection } from '../../db/__tests__/wasmSupport';
import { patternsInLine as linePatterns } from '@/utils/grammarPatterns';
import { countTrack, GRAMMAR_TALLY_KEY, readGrammarTally, recordGrammarTrack } from '../grammarTally';

describe('the grammar tally, on real lines', () => {
  let lines: SentenceBreakdown[] = [];

  beforeAll(async () => {
    setDatabase(engineDatabase((await openTestConnection()).engine));
    // Subtitle-sized lines from the corpus: 500 of them, spread over the whole corpus.
    const rows = await getDatabase().getAllAsync<{ japanese: string }>(
      'SELECT japanese FROM sentences WHERE length(japanese) BETWEEN 6 AND 30 AND id % 11 = 0 ORDER BY id LIMIT 500',
    );
    expect(rows).toHaveLength(500);
    lines = await breakDownTexts(rows.map((row) => row.japanese));
  });
  afterAll(() => setDatabase(null));

  it('works out the grammar of a 500-line track, in idle slices, and keeps it', async () => {
    // The work itself, in one go.
    const started = performance.now();
    for (const line of lines) linePatterns(line.pieces);
    const total = performance.now() - started;
    // The same work as the overlay does it: sliced, with a turn for the page between slices.
    const sliced = performance.now();
    const counts = await countTrack(lines, linePatterns);
    const elapsed = performance.now() - sliced;
    // Measured 18 November 2026: about 70 ms for 500 lines on this PC (breakdown.md 7.9). Only a gross slowdown fails here.
    expect(total).toBeLessThan(2000);
    expect(elapsed).toBeLessThan(4000);

    expect(counts.size).toBeGreaterThan(10);
    expect([...counts.values()].every((n) => n >= 1 && n <= 500)).toBe(true);

    await recordGrammarTrack('youtube:e2e', lines, linePatterns);
    const tally = await readGrammarTally();
    expect(Object.keys(tally)).toHaveLength(counts.size);
    expect(stored[GRAMMAR_TALLY_KEY]).toBeDefined();
    for (const [id, n] of counts) expect(tally[id].met['youtube:e2e']).toBe(n);
  });
});
