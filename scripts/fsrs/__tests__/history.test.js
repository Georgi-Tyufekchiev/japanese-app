/**
 * @jest-environment node
 */
const { historiesFromBackup, trainingItems, reviewCount, AGAIN, HARD, GOOD, EASY } = require('../history');

const at = (day, hour = 12, minute = 0) => new Date(2026, 9, day, hour, minute).toISOString();

const backup = {
  format: 'kanjiapp-backup',
  reviewLog: [
    { literal: '日', wordId: null, mode: 'writing', grade: 1, reviewedAt: at(1), hintUsed: false },
    { literal: '日', wordId: null, mode: 'writing', grade: 1, reviewedAt: at(4), hintUsed: true },
    { literal: '日', wordId: null, mode: 'writing', grade: 0, reviewedAt: at(11), hintUsed: false, practice: true },
    { literal: '日', wordId: null, mode: 'flashcard', grade: 5, reviewedAt: at(2), hintUsed: false },
    { literal: null, wordId: 1234500, mode: 'flashcard', grade: 1, reviewedAt: at(3, 9), hintUsed: false },
    { literal: null, wordId: 1234500, mode: 'flashcard', grade: 4, reviewedAt: at(3, 10), hintUsed: false },
    { literal: null, wordId: 1234500, mode: 'flashcard', grade: 3, reviewedAt: at(6), hintUsed: false },
  ],
};

describe('FSRS training data from a backup', () => {
  it('keeps only the first flashcard rating of each day, as the app schedules; writing keeps every review', () => {
    const repeats = {
      format: 'kanjiapp-backup',
      reviewLog: [
        { literal: '月', wordId: null, mode: 'writing', grade: 0, reviewedAt: at(1, 9), hintUsed: false },
        { literal: '月', wordId: null, mode: 'writing', grade: 1, reviewedAt: at(1, 10), hintUsed: false },
        { literal: '月', wordId: null, mode: 'flashcard', grade: 4, reviewedAt: at(1, 9) },
        { literal: '月', wordId: null, mode: 'flashcard', grade: 1, reviewedAt: at(5, 9) },
        { literal: '月', wordId: null, mode: 'flashcard', grade: 1, reviewedAt: at(5, 9, 5) },
        { literal: '月', wordId: null, mode: 'flashcard', grade: 4, reviewedAt: at(5, 9, 10) },
        { literal: '月', wordId: null, mode: 'flashcard', grade: 4, reviewedAt: at(9, 9) },
      ],
    };
    const { writing, flashcards } = historiesFromBackup(repeats);
    expect(writing[0].map((r) => r.grade)).toEqual([AGAIN, GOOD]);
    const slip = historiesFromBackup({
      format: 'kanjiapp-backup',
      reviewLog: [{ literal: '火', wordId: null, mode: 'writing', grade: 2, reviewedAt: at(1), hintUsed: false }],
    });
    expect(slip.writing[0].map((r) => r.grade)).toEqual([HARD]);
    expect(flashcards[0].map((r) => r.reviewedAt)).toEqual([at(1, 9), at(5, 9), at(9, 9)]);
    expect(flashcards[0].map((r) => r.grade)).toEqual([GOOD, AGAIN, GOOD]);
  });

  it('groups reviews per item with FSRS grades, practice included', () => {
    const { writing, flashcards } = historiesFromBackup(backup);
    expect(writing).toEqual([
      [
        { grade: GOOD, reviewedAt: at(1) },
        { grade: HARD, reviewedAt: at(4) },
        { grade: AGAIN, reviewedAt: at(11) },
      ],
    ]);
    // The word's Good on day 3 repeats that day's Again: only the first rating of a day counts.
    expect(flashcards.map((h) => h.map((r) => r.grade))).toEqual([[EASY], [AGAIN, HARD]]);
    expect(reviewCount(writing)).toBe(3);
  });

  it('makes one training item per later review, with whole days between reviews', () => {
    const { writing, flashcards } = historiesFromBackup(backup);
    expect(trainingItems(writing)).toEqual([
      [
        { rating: GOOD, deltaT: 0 },
        { rating: HARD, deltaT: 3 },
      ],
      [
        { rating: GOOD, deltaT: 0 },
        { rating: HARD, deltaT: 3 },
        { rating: AGAIN, deltaT: 7 },
      ],
    ]);
    // The word's same-day repeat is gone; its Again and the review 3 days later make one item.
    expect(trainingItems(flashcards)).toEqual([
      [
        { rating: AGAIN, deltaT: 0 },
        { rating: HARD, deltaT: 3 },
      ],
    ]);
  });

  it('rejects anything that is not a backup', () => {
    expect(() => historiesFromBackup({ format: 'other' })).toThrow(/Not a KanjiApp backup/);
  });
});
