import { COURSE_PRESETS } from '@/utils/coursePresets';
import { lessonPatterns } from '@/utils/grammarPatterns';
import { lessonContent, lessonListName, lessonSummary, parseLessonLists } from '@/utils/lessonPage';

const MNN = COURSE_PRESETS[0];

describe('lessonContent', () => {
  it('holds the lesson words, expressions, patterns and the kanji of its words', () => {
    const content = lessonContent(MNN, 4);
    expect(content.lesson).toBe(4);
    expect(content.words.map((w) => w.text)).toEqual(['起きる', '寝る', '働く', '休む', '勉強', '終わる']);
    expect(content.expressions.map((w) => w.text)).toContain('大変');
    expect(content.patterns).toEqual(lessonPatterns(4));
    expect(content.patterns.length).toBeGreaterThan(0);
    expect(content.patterns.every((p) => p.points.length > 0)).toBe(true);
    // Distinct, in order of first appearance, kanji only.
    expect(content.kanji.slice(0, 4)).toEqual(['起', '寝', '働', '休']);
    expect(new Set(content.kanji).size).toBe(content.kanji.length);
    expect(content.kanji).not.toContain('る');
  });

  it('adds the kanji of extra spellings (the linked list) without repeating any', () => {
    const base = lessonContent(MNN, 4).kanji;
    const more = lessonContent(MNN, 4, ['学生', '休み']).kanji;
    expect(more.slice(0, base.length)).toEqual(base);
    expect(more).toEqual(expect.arrayContaining(['学', '生']));
    expect(more.filter((k) => k === '休')).toHaveLength(1);
  });

  it('gives an empty lesson (no words) when the preset does not hold it, but still its patterns', () => {
    const content = lessonContent(MNN, 49);
    expect(content.words).toEqual([]);
    expect(content.expressions).toEqual([]);
    expect(content.kanji).toEqual([]);
    expect(content.patterns).toEqual(lessonPatterns(49));
  });
});

describe('lessonSummary', () => {
  it('reads like the line at the top of the page', () => {
    expect(lessonSummary({ wordsTotal: 14, wordsKnown: 9, kanjiTotal: 5, kanjiStarted: 3, patterns: 4 })).toBe(
      '9 of 14 words known · 3 of 5 kanji started · 4 patterns',
    );
  });

  it('uses the singular and leaves out parts with nothing in them', () => {
    expect(lessonSummary({ wordsTotal: 1, wordsKnown: 0, kanjiTotal: 0, kanjiStarted: 0, patterns: 1 })).toBe(
      '0 of 1 word known · 1 pattern',
    );
    expect(lessonSummary({ wordsTotal: 0, wordsKnown: 0, kanjiTotal: 2, kanjiStarted: 2, patterns: 0 })).toBe('2 of 2 kanji started');
    expect(lessonSummary({ wordsTotal: 0, wordsKnown: 0, kanjiTotal: 0, kanjiStarted: 0, patterns: 0 })).toBe(
      'Nothing in this lesson yet',
    );
  });
});

describe('parseLessonLists', () => {
  it('keeps lessons 1-50 with a list name and drops everything else', () => {
    expect(
      parseLessonLists({ '12': ' MNN 12 · words ', 3: 'Three', '0': 'no', '51': 'no', x: 'no', '5': 7, '6': '  ', '2.5': 'no' }),
    ).toEqual({ 12: 'MNN 12 · words', 3: 'Three' });
  });

  it('gives an empty object for anything that is not an object', () => {
    for (const value of [undefined, null, 'x', 4, ['a']]) expect(parseLessonLists(value)).toEqual({});
  });
});

describe('lessonListName', () => {
  it('names the list after the course and the lesson', () => {
    expect(lessonListName(COURSE_PRESETS[0], 12)).toBe('MNN 12 · words');
  });
});
