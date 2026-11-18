import { addLocalDays, formatInterval, localDateString } from '../dates';
import {
  DEFAULT_PARAMETERS,
  previewIntervals,
  ratedOnDay,
  ratingFromQuality,
  replayReviews,
  retrievability,
  scheduleReview,
} from '../fsrs';

const at = (day: number, hour = 12) => new Date(2026, 9, day, hour);

describe('FSRS scheduling', () => {
  it('gives a new card a different interval for each button, Again today', () => {
    const preview = previewIntervals(null, at(1));
    expect(preview.again).toBe(0);
    expect(preview.hard).toBeGreaterThanOrEqual(1);
    expect(preview.hard).toBeLessThan(preview.good);
    expect(preview.good).toBeLessThan(preview.easy);
  });

  it('grows the interval with each successful review and keeps the buttons apart', () => {
    let review = scheduleReview(null, 'good', at(1));
    const intervals = [review.interval];
    for (let i = 0; i < 4; i += 1) {
      const day = new Date(at(1).getTime() + intervals.reduce((a, b) => a + b, 0) * 86_400_000);
      const preview = previewIntervals(review.memory, day);
      expect(preview.hard).toBeLessThan(preview.good);
      expect(preview.good).toBeLessThan(preview.easy);
      review = scheduleReview(review.memory, 'good', day);
      intervals.push(review.interval);
    }
    for (let i = 1; i < intervals.length; i += 1) expect(intervals[i]).toBeGreaterThan(intervals[i - 1]);
  });

  it('makes Again due today and lowers stability; a lapse on a learned card counts', () => {
    const learned = scheduleReview(scheduleReview(null, 'good', at(1)).memory, 'good', at(4));
    const lapse = scheduleReview(learned.memory, 'again', at(15));
    expect(lapse).toMatchObject({ interval: 0, dueDate: '2026-10-15', lapsed: true });
    expect(lapse.memory.stability).toBeLessThan(learned.memory.stability);
    expect(lapse.memory.lapses).toBe(1);
    // Relearned later the same day (the card came back at the end of the session).
    expect(scheduleReview(lapse.memory, 'good', at(15, 13)).interval).toBeGreaterThanOrEqual(1);
  });

  it('schedules sooner for a higher desired retention', () => {
    const memory = scheduleReview(scheduleReview(null, 'good', at(1)).memory, 'good', at(4)).memory;
    expect(previewIntervals(memory, at(12), { retention: 0.95 }).good).toBeLessThan(
      previewIntervals(memory, at(12), { retention: 0.85 }).good,
    );
  });

  it('survives a last review in the future (a clock change)', () => {
    const later = scheduleReview(null, 'good', at(10));
    expect(scheduleReview(later.memory, 'good', at(5)).interval).toBeGreaterThanOrEqual(1);
  });

  it('replays a logged history to the same memory as reviewing live', () => {
    const live = scheduleReview(scheduleReview(null, 'good', at(1)).memory, 'hard', at(4));
    const replayed = replayReviews([
      { rating: 'good', reviewedAt: at(1).toISOString() },
      { rating: 'hard', reviewedAt: at(4).toISOString() },
    ]);
    expect(replayed).toEqual(live);
    expect(replayReviews([])).toBeNull();
    expect([0, 1, 2, 3, 4, 5].map(ratingFromQuality)).toEqual(['again', 'again', 'again', 'hard', 'good', 'easy']);
  });
});

describe('fuzz, parameters and recall', () => {
  // A card reviewed a few times, so its intervals are long enough to be fuzzed.
  const seasoned = () => {
    let review = scheduleReview(null, 'good', at(1), { seed: 'kanji:1' });
    let day = 1;
    for (let i = 0; i < 3; i += 1) {
      day += review.interval;
      review = scheduleReview(review.memory, 'good', new Date(2026, 9, day, 12), { seed: 'kanji:1' });
    }
    return { memory: review.memory, now: new Date(2026, 9, day + review.interval, 12) };
  };

  it('previews exactly what a rating does, fuzz included, for the same item', () => {
    const { memory, now } = seasoned();
    for (const seed of ['kanji:1', 'word:2', 'writing:3']) {
      const preview = previewIntervals(memory, now, { seed });
      const later = new Date(now.getTime() + 5000); // the review happens a few seconds after the preview
      expect(scheduleReview(memory, 'good', later, { seed }).interval).toBe(preview.good);
    }
  });

  it('fuzzes items apart: the same memory gives different intervals for different items', () => {
    const { memory, now } = seasoned();
    const intervals = new Set(Array.from({ length: 12 }, (_, i) => previewIntervals(memory, now, { seed: `kanji:${i}` }).good));
    expect(intervals.size).toBeGreaterThan(1);
  });

  it('schedules with optimized parameters when given, the defaults otherwise', () => {
    const slower = [...DEFAULT_PARAMETERS];
    slower[2] = DEFAULT_PARAMETERS[2] * 3; // initial stability after Good
    expect(previewIntervals(null, at(1), { parameters: slower }).good).toBeGreaterThan(previewIntervals(null, at(1)).good);
    expect(previewIntervals(null, at(1), { parameters: [1, 2, 3] }).good).toBe(previewIntervals(null, at(1)).good);
  });

  it('predicts recall falling with time since the last review', () => {
    const { memory } = seasoned();
    const last = new Date(memory.lastReview);
    const after = (days: number) => retrievability(memory, new Date(last.getTime() + days * 86_400_000));
    expect(after(1)).toBeGreaterThan(after(30));
    expect(after(30)).toBeGreaterThan(after(300));
    expect(retrievability(null)).toBe(0);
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

describe('a card asked again the same day (holdSameDay)', () => {
  const hold = { holdSameDay: true, seed: 'word:1234500' };
  /** A card learned over a few months: a long stability. */
  const mature = replayReviews(
    [1, 4, 13, 41, 111].map((day) => ({ rating: 'good' as const, reviewedAt: new Date(2026, 0, day, 12).toISOString() })),
    hold,
  )!.memory;
  const lapseDay = new Date(2026, 7, 20, 9);
  const later = (minutes: number) => new Date(lapseDay.getTime() + minutes * 60_000);

  it('knows a card rated today, so a repeat offers only missed or not', () => {
    const once = scheduleReview(mature, 'again', lapseDay, hold);
    expect(ratedOnDay(once.memory, later(5))).toBe(true);
    expect(ratedOnDay(once.memory, new Date(2026, 7, 21, 9))).toBe(false);
    expect(ratedOnDay(null, lapseDay)).toBe(false);
    // Hard, Good and Easy give the same interval on the repeat.
    const repeats = (['hard', 'good', 'easy'] as const).map((r) => scheduleReview(once.memory, r, later(5), hold).interval);
    expect(new Set(repeats).size).toBe(1);
  });

  it('counts three misses in one sitting as one lapse', () => {
    const once = scheduleReview(mature, 'again', lapseDay, hold);
    const second = scheduleReview(once.memory, 'again', later(5), hold);
    const third = scheduleReview(second.memory, 'again', later(10), hold);
    expect(third.memory).toEqual(once.memory);
    expect(third.memory.lapses).toBe(mature.lapses + 1);
    expect(third.interval).toBe(0);
    // Without the rule each miss is another lapse (what it fixes).
    const compounding = scheduleReview(scheduleReview(once.memory, 'again', later(5)).memory, 'again', later(10));
    expect(compounding.memory.stability).toBeLessThan(once.memory.stability / 4);
  });

  it('a pass after a miss the same day keeps the miss\'s memory and gives its interval', () => {
    const missed = scheduleReview(mature, 'again', lapseDay, hold);
    const passed = scheduleReview(missed.memory, 'good', later(5), hold);
    expect(passed.memory).toEqual(missed.memory);
    expect(passed.interval).toBeGreaterThanOrEqual(1);
    expect(passed.lapsed).toBe(false);
  });

  it('the next day moves the memory as usual', () => {
    const missed = scheduleReview(mature, 'again', lapseDay, hold);
    const tomorrow = scheduleReview(missed.memory, 'good', new Date(2026, 7, 21, 9), hold);
    expect(tomorrow.memory.stability).toBeGreaterThan(missed.memory.stability);
    expect(tomorrow.memory.reps).toBe(missed.memory.reps + 1);
  });

  it('previews a repeat exactly as it is recorded', () => {
    const missed = scheduleReview(mature, 'again', lapseDay, hold);
    const preview = previewIntervals(missed.memory, later(5), hold);
    for (const rating of ['again', 'hard', 'good', 'easy'] as const) {
      expect(preview[rating]).toBe(scheduleReview(missed.memory, rating, later(5), hold).interval);
    }
  });

  it('a replay of the log with repeats gives the memory the live reviews gave', () => {
    const log = [
      { rating: 'good' as const, reviewedAt: new Date(2026, 9, 1, 9).toISOString() },
      { rating: 'again' as const, reviewedAt: new Date(2026, 9, 5, 9).toISOString() },
      { rating: 'again' as const, reviewedAt: new Date(2026, 9, 5, 9, 4).toISOString() },
      { rating: 'good' as const, reviewedAt: new Date(2026, 9, 5, 9, 8).toISOString() },
    ];
    let live = null as ReturnType<typeof scheduleReview> | null;
    for (const review of log) live = scheduleReview(live?.memory ?? null, review.rating, new Date(review.reviewedAt), hold);
    expect(replayReviews(log, hold)).toEqual(live);
  });
});

describe('days', () => {
  it('counts days by the learner\'s calendar, not UTC: two reviews on one local day are the same day', () => {
    // 00:30 and 23:30 local are on different UTC dates anywhere at least an hour from UTC.
    const first = scheduleReview(null, 'good', new Date(2026, 9, 10, 0, 30));
    const late = scheduleReview(first.memory, 'good', new Date(2026, 9, 10, 23, 30));
    const soon = scheduleReview(first.memory, 'good', new Date(2026, 9, 10, 0, 31));
    expect(late.memory.stability).toBe(soon.memory.stability);
    expect(late.interval).toBe(soon.interval);
  });
});
