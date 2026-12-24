import { grammarActionLabel, previewAfter, shownLesson } from '../lessonView';

const WORKBOOK = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
const label = (lesson: number, drillReady: boolean | null, hasPatterns = true) =>
  grammarActionLabel({ lesson, hasPatterns, drillReady, workbookLessons: WORKBOOK });

describe('the lesson on screen', () => {
  it('is the one browsed to, else the learner’s, else lesson 1', () => {
    expect(shownLesson(12, 11)).toBe(12);
    expect(shownLesson(null, 11)).toBe(11);
    expect(shownLesson(null, null)).toBe(1);
  });

  it('stops being a preview when it is the learner’s own', () => {
    expect(previewAfter(12, 11)).toBe(12);
    expect(previewAfter(11, 11)).toBeNull();
    expect(previewAfter(1, null)).toBe(1);
  });
});

describe('the practice button', () => {
  it('practises a lesson with exercises, whatever the sentence drill holds', () => {
    expect(label(11, null)).toBe('Practise grammar');
    expect(label(11, false)).toBe('Practise grammar');
  });

  it('past the workbook, practises the sentence drill or says it reviews the earlier lessons', () => {
    expect(label(20, true)).toBe('Practise grammar');
    expect(label(20, false)).toBe('Review lessons 1–12');
  });

  it('is left out with no pattern, and while the sentence drill is unknown', () => {
    expect(label(11, true, false)).toBeNull();
    expect(label(20, null)).toBeNull();
  });
});
