/**
 * @jest-environment node
 */
const { historiesFromBackup, trainingItems, reviewCount, AGAIN, HARD, GOOD, EASY } = require('../history');

const at = (day, hour = 12) => new Date(2026, 9, day, hour).toISOString();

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
  it('groups reviews per item with FSRS grades, practice included', () => {
    const { writing, flashcards } = historiesFromBackup(backup);
    expect(writing).toEqual([
      [
        { grade: GOOD, reviewedAt: at(1) },
        { grade: HARD, reviewedAt: at(4) },
        { grade: AGAIN, reviewedAt: at(11) },
      ],
    ]);
    expect(flashcards.map((h) => h.map((r) => r.grade))).toEqual([[EASY], [AGAIN, GOOD, HARD]]);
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
    // The word's same-day relearning alone teaches nothing long-term; with the review 3 days later it does.
    expect(trainingItems(flashcards)).toEqual([
      [
        { rating: AGAIN, deltaT: 0 },
        { rating: GOOD, deltaT: 0 },
        { rating: HARD, deltaT: 3 },
      ],
    ]);
  });

  it('rejects anything that is not a backup', () => {
    expect(() => historiesFromBackup({ format: 'other' })).toThrow(/Not a KanjiApp backup/);
  });
});
