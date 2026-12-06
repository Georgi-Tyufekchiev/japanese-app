import { DIRECTIONS, FAVOUR_VERBS, GIVER_VIEWS, GIVING_PATTERN_IDS, GIVING_VERBS, POLITE_VERBS } from '@/utils/giving';
import { getPattern } from '@/utils/grammarPatterns';
import { REFERENCE_PAGES, referencePageFor } from '@/utils/referencePages';
import { stripRuby } from '@/utils/ruby';

const VERBS = [...GIVING_VERBS, ...POLITE_VERBS, ...FAVOUR_VERBS];

describe('Giving & receiving data', () => {
  it('points only to the three giving patterns, and they point back to the page', () => {
    expect([...GIVING_PATTERN_IDS].sort()).toEqual(['giving', 'giving-polite', 'te-giving']);
    for (const id of GIVING_PATTERN_IDS) {
      expect(getPattern(id)).toBeDefined();
      expect([id, referencePageFor(id)?.key]).toEqual([id, 'giving']);
    }
    expect(REFERENCE_PAGES.find((page) => page.key === 'giving')?.route).toBe('/lessons/giving');
  });

  it('claims no pattern for two reference pages', () => {
    const ids = REFERENCE_PAGES.flatMap((page) => page.patternIds);
    expect(ids.length).toBe(new Set(ids).size);
  });

  it('draws あげる away from my side and くれる, もらう towards it', () => {
    expect(DIRECTIONS.map((d) => [d.verb, d.toMe])).toEqual([
      ['あげる', false],
      ['くれる', true],
      ['もらう', true],
    ]);
  });

  it('uses each verb in its own example, and narrows its sentences to its own spellings', () => {
    for (const verb of VERBS) {
      const stem = verb.head === '差し上げる' ? '差し上げ' : verb.head.replace(/^て/, '').slice(0, -1);
      expect([verb.head, stripRuby(verb.example.ja).includes(stem)]).toEqual([verb.head, true]);
      if (verb.search) expect([verb.head, verb.search.some((s) => stripRuby(verb.example.ja).includes(s))]).toEqual([verb.head, true]);
    }
    // やる is not detected by giving-polite (far more often "do"), so it has no sentences.
    expect(POLITE_VERBS.find((v) => v.head === 'やる')?.search).toBeUndefined();
  });

  it('says one event from both sides, and あげる only from the giver', () => {
    expect(GIVER_VIEWS.map((v) => stripRuby(v.ja))).toEqual([
      '田中さんが私に本をくれました。',
      '私は田中さんに本をもらいました。',
      '私は田中さんに本をあげました。',
    ]);
    expect(GIVER_VIEWS[0].flow).toBe(GIVER_VIEWS[1].flow);
  });
});
