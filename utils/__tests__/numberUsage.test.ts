import { getPattern } from '@/utils/grammarPatterns';
import { NUMBER_USE_PATTERN_IDS, NUMBER_USES } from '@/utils/numberUsage';
import { referencePageFor } from '@/utils/referencePages';

const KANJI = /[㐀-䶿一-鿿]/u;

describe('numbers in a sentence', () => {
  it('lists the counting and time patterns of Minna no Nihongo 11, each a real pattern', () => {
    expect(NUMBER_USE_PATTERN_IDS).toEqual(['counter-placement', 'duration', 'period-ni-kai', 'gurai-goro', 'dake']);
    for (const use of NUMBER_USES) {
      const pattern = getPattern(use.patternId);
      expect(pattern).toBeDefined();
      // The note and example are the pattern's own: nothing new to source.
      expect(use.note).toBe(pattern?.note);
      expect(use.example).toEqual(pattern?.example);
    }
  });

  it('gives a reading for every head with a kanji', () => {
    for (const use of NUMBER_USES) if (KANJI.test(use.head)) expect([use.head, use.reading]).toEqual([use.head, expect.any(String)]);
  });

  it('points each of those patterns to Counters & numbers', () => {
    for (const id of NUMBER_USE_PATTERN_IDS) expect([id, referencePageFor(id)?.key]).toEqual([id, 'numbers']);
  });
});
