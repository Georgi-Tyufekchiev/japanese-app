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
  it('gives a new card a different interval for each button', () => {
    expect(previewIntervals(NEW_CARD)).toEqual({ again: 0, hard: 1, good: 2, easy: 4 });
    expect(reviewSm2(NEW_CARD, 'good')).toMatchObject({ repetition: 1, interval: 2, easeFactor: 2.5, lapsed: false });
  });

  it('grows Good by the ease factor, Hard by 1.2 and Easy by a bonus, always a day apart', () => {
    const first = reviewSm2(NEW_CARD, 'good');
    expect(previewIntervals(first)).toEqual({ again: 0, hard: 3, good: 5, easy: 7 });
    const second = reviewSm2(first, 'good');
    expect(second).toMatchObject({ repetition: 2, interval: 5 });
    expect(reviewSm2(second, 'good')).toMatchObject({ repetition: 3, interval: 13 });
    expect(previewIntervals({ repetition: 4, interval: 40, easeFactor: 2.5 })).toEqual({
      again: 0,
      hard: 48,
      good: 100,
      easy: 135,
    });
  });

  it('keeps the buttons apart even for a hard card with a short interval', () => {
    const intervals = previewIntervals({ repetition: 3, interval: 1, easeFactor: 1.3 });
    expect(intervals.hard).toBeLessThan(intervals.good);
    expect(intervals.good).toBeLessThan(intervals.easy);
  });

  it('adjusts the ease factor by grade', () => {
    expect(reviewSm2(NEW_CARD, 'easy').easeFactor).toBe(2.6);
    expect(reviewSm2(NEW_CARD, 'good').easeFactor).toBe(2.5);
    expect(reviewSm2(NEW_CARD, 'hard').easeFactor).toBe(2.36);
    expect(reviewSm2(NEW_CARD, 'again').easeFactor).toBe(1.96);
  });

  it('treats Hard as a pass and Again as a lapse that is due again today', () => {
    const learned = { repetition: 4, interval: 40, easeFactor: 2.5 };
    expect(reviewSm2(learned, 'hard')).toMatchObject({ repetition: 5, lapsed: false });
    const lapse = reviewSm2(learned, 'again');
    expect(lapse).toMatchObject({ repetition: 0, interval: 0, lapsed: true });
    // Relearning starts from the first intervals again.
    expect(previewIntervals(lapse)).toMatchObject({ hard: 1, good: 2, easy: 4 });
  });

  it('never lets the ease factor fall below 1.3', () => {
    let state = NEW_CARD;
    for (let i = 0; i < 10; i += 1) state = reviewSm2(state, 'again');
    expect(state.easeFactor).toBe(MIN_EASE_FACTOR);
  });
});

describe('dates and labels', () => {
  it('formats local dates and adds days across month ends', () => {
    expect(localDateString(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
    expect(addLocalDays(new Date(2026, 9, 30, 8), 3)).toBe('2026-11-02');
  });

  it('labels intervals compactly', () => {
    expect(formatInterval(0)).toBe('today');
    expect(formatInterval(1)).toBe('1d');
    expect(formatInterval(21)).toBe('3w');
    expect(formatInterval(120)).toBe('4mo');
    expect(formatInterval(730)).toBe('2y');
  });
});
