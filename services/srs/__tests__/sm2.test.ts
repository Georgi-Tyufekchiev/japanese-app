import {
  addLocalDays,
  formatInterval,
  localDateString,
  MIN_EASE_FACTOR,
  NEW_CARD,
  previewIntervals,
  reviewSm2,
} from '../sm2';

describe('reviewSm2', () => {
  it('follows the SM-2 interval sequence 1, 6, then interval x EF', () => {
    const first = reviewSm2(NEW_CARD, 'good');
    expect(first).toMatchObject({ repetition: 1, interval: 1, easeFactor: 2.5, lapsed: false });
    const second = reviewSm2(first, 'good');
    expect(second).toMatchObject({ repetition: 2, interval: 6 });
    const third = reviewSm2(second, 'good');
    expect(third).toMatchObject({ repetition: 3, interval: 15 });
  });

  it('adjusts the ease factor by grade', () => {
    expect(reviewSm2(NEW_CARD, 'easy').easeFactor).toBe(2.6);
    expect(reviewSm2(NEW_CARD, 'good').easeFactor).toBe(2.5);
    expect(reviewSm2(NEW_CARD, 'hard').easeFactor).toBe(2.36);
    expect(reviewSm2(NEW_CARD, 'again').easeFactor).toBe(1.96);
  });

  it('lets Easy skip ahead on a new card, and grows from there', () => {
    const easy = reviewSm2(NEW_CARD, 'easy');
    expect(easy).toMatchObject({ repetition: 1, interval: 4, easeFactor: 2.6 });
    expect(reviewSm2(easy, 'good')).toMatchObject({ repetition: 2, interval: 10 });
    expect(previewIntervals(NEW_CARD)).toEqual({ again: 1, hard: 1, good: 1, easy: 4 });
  });

  it('treats Hard as a pass and Again as a lapse', () => {
    const learned = { repetition: 4, interval: 40, easeFactor: 2.5 };
    expect(reviewSm2(learned, 'hard')).toMatchObject({ repetition: 5, lapsed: false });
    expect(reviewSm2(learned, 'again')).toMatchObject({ repetition: 0, interval: 1, lapsed: true });
  });

  it('never lets the ease factor fall below 1.3', () => {
    let state = NEW_CARD;
    for (let i = 0; i < 10; i += 1) state = reviewSm2(state, 'again');
    expect(state.easeFactor).toBe(MIN_EASE_FACTOR);
  });

  it('previews each button', () => {
    expect(previewIntervals({ repetition: 2, interval: 6, easeFactor: 2.5 })).toEqual({
      again: 1,
      hard: 14,
      good: 15,
      easy: 16,
    });
  });
});

describe('dates and labels', () => {
  it('formats local dates and adds days across month ends', () => {
    expect(localDateString(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
    expect(addLocalDays(new Date(2026, 9, 30, 8), 3)).toBe('2026-11-02');
  });

  it('labels intervals compactly', () => {
    expect(formatInterval(1)).toBe('1d');
    expect(formatInterval(21)).toBe('3w');
    expect(formatInterval(120)).toBe('4mo');
    expect(formatInterval(730)).toBe('2y');
  });
});
