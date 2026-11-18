import { beforeEach, describe, expect, it, vi } from 'vitest';

const stored: Record<string, unknown> = {};
vi.mock('wxt/browser', () => ({
  browser: {
    storage: {
      local: {
        get: async (key: string) => ({ [key]: structuredClone(stored[key]) }),
        set: async (items: Record<string, unknown>) => {
          // A slow write, so two quick records would overwrite each other if they were not taken one at a time.
          await new Promise((resolve) => setTimeout(resolve, 5));
          Object.assign(stored, structuredClone(items));
        },
      },
    },
  },
}));

import type { SentenceBreakdown } from '@/services/db/breakdown';

import {
  addMet,
  addOpen,
  countTrack,
  GRAMMAR_MAX_PATTERNS,
  GRAMMAR_MAX_SOURCES,
  GRAMMAR_OPEN_GAP_MS,
  GRAMMAR_TALLY_KEY,
  parseGrammarTally,
  rankGrammar,
  readGrammarTally,
  recordGrammarOpen,
  recordGrammarTrack,
  type GrammarTally,
} from '../grammarTally';

/** A line whose "pieces" are the ids of the patterns it uses (the test's own patternsOf reads them back). */
const line = (...ids: string[]) => ({ text: '', kanji: {}, pieces: ids }) as unknown as SentenceBreakdown;
const patternsOf = (pieces: unknown) => (pieces as string[]).map((id) => ({ id }));

beforeEach(() => {
  delete stored[GRAMMAR_TALLY_KEY];
});

describe('the grammar tally (Study → Grammar → From your videos)', () => {
  it('counts the lines a pattern comes up in per source, once per line, and a track counted again replaces itself', async () => {
    const counts = await countTrack([line('te-kara', 'te-kara', 'tai-form'), line('te-kara'), null], patternsOf);
    expect(Object.fromEntries(counts)).toEqual({ 'te-kara': 2, 'tai-form': 1 });
    let tally = addMet({}, 'youtube:a', counts);
    expect(tally['te-kara']).toEqual({ met: { 'youtube:a': 2 }, opened: 0, at: 0 });
    tally = addMet(tally, 'youtube:a', new Map([['te-kara', 1]]));
    expect(tally['te-kara'].met).toEqual({ 'youtube:a': 1 });
    tally = addMet(tally, 'song:b', new Map([['te-kara', 4]]));
    expect(tally['te-kara'].met).toEqual({ 'youtube:a': 1, 'song:b': 4 });
    expect(tally['tai-form'].met).toEqual({ 'youtube:a': 1 });
  });

  it('a track with no pattern changes nothing', () => {
    const tally: GrammarTally = { x: { met: { a: 1 }, opened: 0, at: 0 } };
    expect(addMet(tally, 'youtube:z', new Map())).toBe(tally);
  });

  it('gives the page a turn on a long track and still counts every line', async () => {
    let clock = 0;
    const lines = Array.from({ length: 300 }, () => line('te-kara'));
    // Each line "costs" 1 ms: a slice of 8 ms ends after 8 lines, so the track is read in about 38 slices.
    const counts = await countTrack(lines, (pieces) => {
      clock += 1;
      return patternsOf(pieces);
    }, () => clock);
    expect(counts.get('te-kara')).toBe(300);
  });

  it('counts an open, and a second open within a minute is the same open', () => {
    let tally = addOpen({}, 'te-kara', 1_000);
    expect(tally['te-kara']).toEqual({ met: {}, opened: 1, at: 1_000 });
    expect(addOpen(tally, 'te-kara', 1_000 + GRAMMAR_OPEN_GAP_MS - 1)).toBe(tally);
    tally = addOpen(tally, 'te-kara', 1_000 + GRAMMAR_OPEN_GAP_MS);
    expect(tally['te-kara'].opened).toBe(2);
    tally = addMet(tally, 'youtube:a', new Map([['te-kara', 3]]));
    expect(tally['te-kara']).toEqual({ met: { 'youtube:a': 3 }, opened: 2, at: 1_000 + GRAMMAR_OPEN_GAP_MS });
  });

  it('ranks the most met first, then the most opened, and only what exists', () => {
    const tally: GrammarTally = {
      a: { met: { x: 2, y: 2 }, opened: 0, at: 0 },
      b: { met: { x: 4 }, opened: 1, at: 5 },
      c: { met: { x: 4 }, opened: 3, at: 5 },
      d: { met: {}, opened: 2, at: 5 },
      gone: { met: { x: 99 }, opened: 0, at: 0 },
    };
    expect(rankGrammar(tally, (id) => id !== 'gone')).toEqual([
      { id: 'c', met: 4, opened: 3 },
      { id: 'b', met: 4, opened: 1 },
      { id: 'a', met: 4, opened: 0 },
      { id: 'd', met: 0, opened: 2 },
    ]);
    expect(rankGrammar({})).toEqual([]);
  });

  it('keeps itself small: sources per pattern and patterns', () => {
    let tally: GrammarTally = {};
    for (let i = 0; i < GRAMMAR_MAX_SOURCES + 5; i++) tally = addMet(tally, `youtube:${i}`, new Map([['p', i + 1]]));
    expect(Object.keys(tally.p.met)).toHaveLength(GRAMMAR_MAX_SOURCES);
    expect(tally.p.met[`youtube:${GRAMMAR_MAX_SOURCES + 4}`]).toBe(GRAMMAR_MAX_SOURCES + 5);
    const many = new Map(Array.from({ length: GRAMMAR_MAX_PATTERNS + 20 }, (_, i) => [`p${i}`, i + 1] as const));
    expect(Object.keys(addMet({}, 's', many))).toHaveLength(GRAMMAR_MAX_PATTERNS);
  });

  it('reads what is stored, drops what is damaged, and stores nothing odd', async () => {
    expect(parseGrammarTally({ ok: { met: { a: 1 }, opened: 2, at: 3 }, bad: 5, worse: { met: { a: 0 }, opened: 0 } })).toEqual({ ok: { met: { a: 1 }, opened: 2, at: 3 } });
    expect(() => parseGrammarTally([])).toThrow();
    stored[GRAMMAR_TALLY_KEY] = 'junk';
    expect(await readGrammarTally()).toEqual({});
  });

  it('records a track and opens in storage one at a time, so neither overwrites the other', async () => {
    await Promise.all([
      recordGrammarTrack('youtube:a', [line('te-kara'), line('te-kara', 'tai-form')], patternsOf),
      recordGrammarOpen('te-kara', 5_000),
      recordGrammarOpen('nai-form', 5_000),
    ]);
    const tally = await readGrammarTally();
    expect(tally['te-kara']).toEqual({ met: { 'youtube:a': 2 }, opened: 1, at: 5_000 });
    expect(tally['tai-form']).toEqual({ met: { 'youtube:a': 1 }, opened: 0, at: 0 });
    expect(tally['nai-form']).toEqual({ met: {}, opened: 1, at: 5_000 });
  });
});
