import { computeStreak, dailyRotation, dayIndex, estimateMinutes, reviewTotals, studyWords } from '../today';

describe('computeStreak', () => {
  it('counts consecutive days ending today', () => {
    expect(computeStreak(['2026-10-21', '2026-10-20', '2026-10-19', '2026-10-17'], '2026-10-21')).toEqual({
      days: 3,
      activeToday: true,
    });
  });

  it('keeps yesterday’s streak alive before today’s first review', () => {
    expect(computeStreak(['2026-10-20', '2026-10-19'], '2026-10-21')).toEqual({ days: 2, activeToday: false });
  });

  it('breaks after a whole day without study, across month ends', () => {
    expect(computeStreak(['2026-10-19'], '2026-10-21').days).toBe(0);
    expect(computeStreak(['2026-11-01', '2026-10-31', '2026-10-30'], '2026-11-01').days).toBe(3);
    expect(computeStreak([], '2026-10-21')).toEqual({ days: 0, activeToday: false });
  });
});

describe('dayIndex', () => {
  it('is stable for a date and varies across dates', () => {
    expect(dayIndex('2026-10-21', 100)).toBe(dayIndex('2026-10-21', 100));
    const week = ['2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25'].map((d) => dayIndex(d, 1000));
    expect(new Set(week).size).toBe(week.length);
    for (const i of week) expect(i).toBeGreaterThanOrEqual(0);
    expect(dayIndex('2026-10-21', 0)).toBe(0);
  });
});

function addDays(date: string, days: number): string {
  const d = new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

describe('dailyRotation', () => {
  const dayNumber = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  /** The first day of the round that holds `date`. */
  const roundStart = (date: string, count: number) => addDays(date, -(dayNumber(date) % count));

  it('is stable, in range, and 0 for an empty or single pool', () => {
    expect(dailyRotation('2026-10-21', 166)).toBe(dailyRotation('2026-10-21', 166));
    for (let i = 0; i < 400; i += 1) {
      const index = dailyRotation(addDays('2026-01-01', i), 37);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(37);
    }
    expect(dailyRotation('2026-10-21', 0)).toBe(0);
    expect(dailyRotation('2026-10-21', 1)).toBe(0);
  });

  it('shows every index once in a round of count days', () => {
    for (const count of [2, 3, 7, 20, 80, 166]) {
      const start = roundStart('2026-06-15', count);
      const seen = Array.from({ length: count }, (_, i) => dailyRotation(addDays(start, i), count));
      expect(new Set(seen).size).toBe(count);
      expect(Math.min(...seen)).toBe(0);
      expect(Math.max(...seen)).toBe(count - 1);
    }
  });

  it('never repeats within a week for a pool of 18 or more', () => {
    for (const count of [18, 20, 80, 166, 1000]) {
      const picks = Array.from({ length: 400 }, (_, i) => dailyRotation(addDays('2026-06-01', i), count));
      for (let i = 0; i + 7 <= picks.length; i += 1) {
        expect(new Set(picks.slice(i, i + 7)).size).toBe(7);
      }
    }
  });

  it('does not repeat across a round boundary (pools of 3 or more)', () => {
    for (const count of [3, 4, 5, 11, 40]) {
      let previous = dailyRotation('2026-01-01', count);
      for (let i = 1; i < 600; i += 1) {
        const next = dailyRotation(addDays('2026-01-01', i), count);
        expect(next).not.toBe(previous);
        previous = next;
      }
    }
  });

  it('orders rounds differently', () => {
    const order = (start: string) => Array.from({ length: 20 }, (_, i) => dailyRotation(addDays(start, i), 20));
    const first = roundStart('2026-06-15', 20);
    expect(order(first)).not.toEqual(order(addDays(first, 20)));
  });
});

describe('estimateMinutes', () => {
  it('rounds to whole minutes, at least one when there is work', () => {
    expect(estimateMinutes(0, 0)).toBe(0);
    expect(estimateMinutes(0, 2)).toBe(1);
    expect(estimateMinutes(12, 30)).toBe(13);
  });
});

describe('reviewTotals', () => {
  const none = { due: 0, fresh: 0 };

  it('adds each queue and all of them', () => {
    const totals = reviewTotals({ due: 40, fresh: 1 }, { due: 6, fresh: 1 }, { due: 51, fresh: 2 });
    expect(totals).toMatchObject({ writing: 41, flashcards: 7, myWords: 53, left: 101, due: 97, fresh: 4 });
    // Kanji cards and My words take the same time each.
    expect(totals.minutes).toBe(estimateMinutes(41, 60));
  });

  it('is zero, with no time, when nothing is left', () => {
    expect(reviewTotals(none, none, none)).toEqual({ writing: 0, flashcards: 0, myWords: 0, left: 0, due: 0, fresh: 0, minutes: 0 });
  });

  it('says at least a minute for a single card', () => {
    expect(reviewTotals(none, none, { due: 1, fresh: 0 })).toMatchObject({ left: 1, minutes: 1 });
  });
});

describe('studyWords', () => {
  it('says "to study" with the split once anything new is in it', () => {
    expect(studyWords({ due: 12, fresh: 5 })).toEqual({ verb: 'to study', split: '12 due · 5 new' });
    expect(studyWords({ due: 0, fresh: 5 })).toEqual({ verb: 'to study', split: '5 new' });
  });

  it('says "to review", with no split, when all of it is due', () => {
    expect(studyWords({ due: 12, fresh: 0 })).toEqual({ verb: 'to review', split: null });
  });
});
