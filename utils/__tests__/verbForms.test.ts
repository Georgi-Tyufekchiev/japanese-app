import { WORD_GROUP_LABELS, wordGroup } from '@/utils/conjugation';
import { getPattern } from '@/utils/grammarPatterns';
import { REFERENCE_PAGES, referencePageFor } from '@/utils/referencePages';
import {
  isTableVerb,
  MODEL_VERBS,
  VERB_FORM_PATTERN_IDS,
  VERB_FORM_ROWS,
  VERB_FORMS_ON_ANOTHER_PAGE,
  VERB_GROUPS,
  verbFormCells,
} from '@/utils/verbForms';

describe('Verb forms data', () => {
  it('links every row to a real pattern, and its patterns point back to the page', () => {
    for (const row of VERB_FORM_ROWS) if (row.patternId) expect([row.key, getPattern(row.patternId)?.id]).toEqual([row.key, row.patternId]);
    for (const id of VERB_FORM_PATTERN_IDS) expect([id, referencePageFor(id)?.key]).toEqual([id, 'verbs']);
    for (const id of VERB_FORMS_ON_ANOTHER_PAGE) {
      expect(VERB_FORM_ROWS.some((row) => row.patternId === id)).toBe(true);
      expect(referencePageFor(id)?.key).not.toBe('verbs');
    }
    expect(REFERENCE_PAGES.find((page) => page.key === 'verbs')?.route).toBe('/lessons/verbs');
    const ids = REFERENCE_PAGES.flatMap((page) => page.patternIds);
    expect(ids.length).toBe(new Set(ids).size);
  });

  it('names the groups as the Words tab does', () => {
    expect(VERB_GROUPS.slice(0, 2).map((g) => [g.title, WORD_GROUP_LABELS[wordGroup(g.verbs[0].code)!]])).toEqual([
      ['u-verb', 'u-verb'],
      ['ru-verb', 'ru-verb'],
    ]);
  });

  it('builds every form of every model verb from the conjugation code', () => {
    const table = MODEL_VERBS.map((verb) => verbFormCells(verb)?.map((form) => form.written));
    expect(table).toEqual([
      ['書く', '書きます', '書いて', '書かない', '書いた', '書いたら', '書ける', '書こう', '書け', '書けば', '書かれる', '書かせる'],
      ['食べる', '食べます', '食べて', '食べない', '食べた', '食べたら', '食べられる', '食べよう', '食べろ', '食べれば', '食べられる', '食べさせる'],
      ['する', 'します', 'して', 'しない', 'した', 'したら', 'できる', 'しよう', 'しろ', 'すれば', 'される', 'させる'],
      ['来る', '来ます', '来て', '来ない', '来た', '来たら', '来られる', '来よう', '来い', '来れば', '来られる', '来させる'],
    ]);
    expect(verbFormCells(MODEL_VERBS[3])?.map((form) => form.reading).slice(0, 4)).toEqual(['くる', 'きます', 'きて', 'こない']);
  });

  it('takes verbs only, and shows nothing for a spelling that doesn’t conjugate', () => {
    expect(['v5k', 'v1', 'vk', 'vs-i', 'vz'].every(isTableVerb)).toBe(true);
    expect(['vs', 'adj-i', 'n', null].some(isTableVerb)).toBe(false);
    expect(verbFormCells({ written: '行く', reading: 'いく', code: 'v5k-s' })?.[2].written).toBe('行って');
    expect(verbFormCells({ written: '書く', reading: 'かく', code: 'v1' })).toBeNull();
  });
});
