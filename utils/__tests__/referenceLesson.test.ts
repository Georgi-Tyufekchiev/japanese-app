import { getPattern } from '@/utils/grammarPatterns';
import { isLaterLesson, itemLesson, patternLesson } from '@/utils/referenceLesson';
import { REFERENCE_PAGES } from '@/utils/referencePages';

describe('referenceLesson', () => {
  it('gives the lesson of the linked pattern', () => {
    expect(patternLesson('ga-subject')).toBe(9);
    expect(patternLesson('wa-topic')).toBe(1);
  });

  it('gives no lesson without a pattern, for an unknown id or a pattern the book does not teach', () => {
    expect(patternLesson(undefined)).toBeNull();
    expect(patternLesson(null)).toBeNull();
    expect(patternLesson('')).toBeNull();
    expect(patternLesson('no-such-pattern')).toBeNull();
    expect(patternLesson('koto-ni-suru')).toBeNull();
  });

  it('marks only lessons after the learner’s, and nothing with no lesson set', () => {
    expect(isLaterLesson(10, 9)).toBe(true);
    expect(isLaterLesson(9, 9)).toBe(false);
    expect(isLaterLesson(1, 9)).toBe(false);
    expect(isLaterLesson(10, null)).toBe(false);
    expect(isLaterLesson(null, 9)).toBe(false);
  });

  it('puts the two together for an item', () => {
    expect(itemLesson('ga-subject', 5)).toEqual({ lesson: 9, later: true });
    expect(itemLesson('ga-subject', 9)).toEqual({ lesson: 9, later: false });
    expect(itemLesson('ga-subject', null)).toEqual({ lesson: 9, later: false });
    expect(itemLesson('koto-ni-suru', 1)).toEqual({ lesson: null, later: false });
    expect(itemLesson(undefined, 1)).toEqual({ lesson: null, later: false });
  });

  it('agrees with the patterns for every reference page', () => {
    for (const page of REFERENCE_PAGES)
      for (const id of page.patternIds) expect(patternLesson(id)).toBe(getPattern(id)?.mnn ?? null);
  });
});
