import { COURSE_PRESETS } from '@/utils/coursePresets';
import { lessonPatterns } from '@/utils/grammarPatterns';
import {
  lessonContent,
  lessonListName,
  lessonSummary,
  parseLessonLists,
  REMINDER_OWN_LESSON_WEIGHT,
  reminderOfTheDay,
} from '@/utils/lessonPage';
import { lessonNoteKey } from '@/utils/lessonNotes';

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
      '9 of 14 words known · 3 kanji started · 4 patterns',
    );
  });

  it('counts only the kanji the learner has started, never the whole set', () => {
    // The page lists started kanji alone, so there is no "of 5"; none started leaves the part out.
    expect(lessonSummary({ wordsTotal: 14, wordsKnown: 9, kanjiTotal: 5, kanjiStarted: 0, patterns: 4 })).toBe(
      '9 of 14 words known · 4 patterns',
    );
    expect(lessonSummary({ wordsTotal: 3, wordsKnown: 0, kanjiTotal: 40, kanjiStarted: 1, patterns: 0 })).toBe(
      '0 of 3 words known · 1 kanji started',
    );
  });

  it('uses the singular and leaves out parts with nothing in them', () => {
    expect(lessonSummary({ wordsTotal: 1, wordsKnown: 0, kanjiTotal: 0, kanjiStarted: 0, patterns: 1 })).toBe(
      '0 of 1 word known · 1 pattern',
    );
    expect(lessonSummary({ wordsTotal: 0, wordsKnown: 0, kanjiTotal: 2, kanjiStarted: 2, patterns: 0 })).toBe('2 kanji started');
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

describe('lessonNoteKey', () => {
  it('is the kind and a hash of the text, the same for the same note on every device', () => {
    expect(lessonNoteKey('line', '学生[がくせい]です。')).toBe(lessonNoteKey('line', '学生[がくせい]です。'));
    expect(lessonNoteKey('line', 'ねこです。')).toMatch(/^l:[0-9a-f]{8}$/);
    expect(lessonNoteKey('word', 'ねこ')).toMatch(/^w:[0-9a-f]{8}$/);
    expect(lessonNoteKey('word', 'ねこ')).not.toBe(lessonNoteKey('line', 'ねこ'));
    // Composed and decomposed kana are one note.
    expect(lessonNoteKey('word', 'が')).toBe(lessonNoteKey('word', 'が'));
  });
});

describe('reminderOfTheDay', () => {
  const days = Array.from({ length: 120 }, (_, i) => `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`);

  it('is the same pattern on the same date', () => {
    for (const day of days.slice(0, 20)) expect(reminderOfTheDay(12, day)).toBe(reminderOfTheDay(12, day));
  });

  it('has none without a lesson', () => {
    expect(reminderOfTheDay(null, '2026-11-19')).toBeNull();
  });

  it('draws only from lessons 1 to the learner’s, and only patterns with points', () => {
    for (const lesson of [1, 5, 12, 50]) {
      for (const day of days) {
        const pattern = reminderOfTheDay(lesson, day);
        expect(pattern).not.toBeNull();
        expect(pattern!.mnn).toBeGreaterThanOrEqual(1);
        expect(pattern!.mnn).toBeLessThanOrEqual(lesson);
        expect(pattern!.points.length).toBeGreaterThan(0);
      }
    }
  });

  it('varies from day to day and draws the learner’s own lesson more often than an earlier one', () => {
    const lesson = 12;
    const drawn = days.map((day) => reminderOfTheDay(lesson, day)!);
    expect(new Set(drawn.map((p) => p.id)).size).toBeGreaterThan(10);
    const own = lessonPatterns(lesson).length;
    const earlier = [...Array(lesson - 1).keys()].reduce((n, i) => n + lessonPatterns(i + 1).length, 0);
    const expectedShare = (own * REMINDER_OWN_LESSON_WEIGHT) / (own * REMINDER_OWN_LESSON_WEIGHT + earlier);
    const share = drawn.filter((p) => p.mnn === lesson).length / drawn.length;
    // Against the plain share an own pattern would get, and near the weighted one.
    expect(share).toBeGreaterThan(own / (own + earlier));
    expect(Math.abs(share - expectedShare)).toBeLessThan(0.1);
  });

  it('shows lesson 1’s patterns on its first day, whatever the date', () => {
    for (const day of days) expect(reminderOfTheDay(1, day)!.mnn).toBe(1);
  });
});
