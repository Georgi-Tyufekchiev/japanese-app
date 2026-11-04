import { describe, expect, it } from 'vitest';

import { balance, COIN_RATES, DAILY_CAP, earned, earnedByDay, SOURCE_CAPS, type CoinFacts, type CoinReview } from '../coins';

// A fixed zone, so the tests give the same answer on every PC: UTC+9, days turn at 15:00Z.
const JST = 9 * 60 * 60 * 1000;
const localDay = (iso: string) => new Date(Date.parse(iso) + JST).toISOString().slice(0, 10);

const facts = (parts: Partial<CoinFacts> = {}): CoinFacts => ({ reviews: [], wordMarks: [], savedLines: [], dailies: [], ...parts });
const review = (at: string, extra: Partial<CoinReview> = {}): CoinReview => ({ at, practice: false, mode: 'writing', wordId: null, grade: 1, ...extra });
const many = (n: number, at: string, extra: Partial<CoinReview> = {}) => Array.from({ length: n }, () => review(at, extra));
const day = (f: CoinFacts, d: string) => earnedByDay(f, localDay).get(d);

describe('coin rates and caps', () => {
  it('pays 1 文 per review, whatever the grade or mode', () => {
    const f = facts({ reviews: [review('2026-10-01T01:00:00Z', { grade: 0 }), review('2026-10-01T02:00:00Z', { mode: 'flashcard', wordId: 5, grade: 4 })] });
    expect(day(f, '2026-10-01')).toMatchObject({ reviews: 2, total: 2 });
  });

  it('pays a third for practice, rounded down, up to 15', () => {
    expect(day(facts({ reviews: many(8, '2026-10-01T01:00:00Z', { practice: true }) }), '2026-10-01')?.practice).toBe(2);
    expect(day(facts({ reviews: many(200, '2026-10-01T01:00:00Z', { practice: true }) }), '2026-10-01')?.practice).toBe(SOURCE_CAPS.practice);
  });

  it('pays 10 per solved daily, up to 30, on the day it was played; unsolved ones earn nothing', () => {
    const dailies = [
      ...[1, 2, 3, 4].map(() => ({ day: '2026-10-02', solved: true })),
      { day: '2026-10-03', solved: false },
    ];
    expect(day(facts({ dailies }), '2026-10-02')?.dailies).toBe(SOURCE_CAPS.daily);
    expect(day(facts({ dailies }), '2026-10-03')).toBeUndefined();
  });

  it('pays 2 per saved line, up to 10, on the line’s local day', () => {
    const lines = Array.from({ length: 9 }, () => ({ at: '2026-10-01T14:59:00Z' }));
    expect(day(facts({ savedLines: lines }), '2026-10-01')?.savedLines).toBe(SOURCE_CAPS.savedLine);
    // 15:00Z is local midnight: the next local day.
    expect(day(facts({ savedLines: [{ at: '2026-10-01T15:00:00Z' }] }), '2026-10-02')?.savedLines).toBe(COIN_RATES.savedLine);
  });

  it('caps the day at 100 after every source’s own cap', () => {
    const f = facts({
      reviews: [...many(150, '2026-10-01T01:00:00Z'), ...many(100, '2026-10-01T01:00:00Z', { practice: true })],
      savedLines: Array.from({ length: 10 }, () => ({ at: '2026-10-01T01:00:00Z' })),
    });
    const d = day(f, '2026-10-01')!;
    expect(d.reviews + d.practice + d.savedLines).toBeGreaterThan(DAILY_CAP);
    expect(d.total).toBe(DAILY_CAP);
    expect(earned(f, localDay)).toBe(DAILY_CAP);
  });

  it('sums day totals over the days, and a missed day earns and costs nothing', () => {
    const f = facts({ reviews: [...many(60, '2026-10-01T01:00:00Z'), ...many(40, '2026-10-03T01:00:00Z')] });
    expect([...earnedByDay(f, localDay).keys()]).toEqual(['2026-10-01', '2026-10-03']);
    expect(earned(f, localDay)).toBe(100);
  });

  it('turns the day at local midnight', () => {
    const f = facts({ reviews: [review('2026-10-01T14:59:59Z'), review('2026-10-01T15:00:00Z')] });
    expect(day(f, '2026-10-01')?.reviews).toBe(1);
    expect(day(f, '2026-10-02')?.reviews).toBe(1);
  });

  it('earns nothing from no history, and a missing daily_results is just an empty list', () => {
    expect(earned(facts(), localDay)).toBe(0);
    expect(earnedByDay(facts({ dailies: [] }), localDay).size).toBe(0);
  });
});

describe('words newly known', () => {
  const word = (at: string, extra: Partial<CoinReview> = {}) => review(at, { mode: 'flashcard', wordId: 7, grade: 4, ...extra });

  it('credits a Hard-or-better review 21 days after the previous one, not 19', () => {
    const at19 = facts({ reviews: [word('2026-09-01T01:00:00Z'), word('2026-09-20T01:00:00Z')] });
    expect(day(at19, '2026-09-20')?.knownWords ?? 0).toBe(0);
    const at21 = facts({ reviews: [word('2026-09-01T01:00:00Z'), word('2026-09-22T01:00:00Z')] });
    expect(day(at21, '2026-09-22')?.knownWords).toBe(COIN_RATES.knownWord);
  });

  it('needs a grade of Hard (3) or better', () => {
    const f = facts({ reviews: [word('2026-09-01T01:00:00Z'), word('2026-09-25T01:00:00Z', { grade: 1 })] });
    expect(day(f, '2026-09-25')?.knownWords ?? 0).toBe(0);
    const hard = facts({ reviews: [word('2026-09-01T01:00:00Z'), word('2026-09-25T01:00:00Z', { grade: 3 })] });
    expect(day(hard, '2026-09-25')?.knownWords).toBe(2);
  });

  it('ignores practice rows as a credit, but they still count as the previous review', () => {
    const practiceCredit = facts({ reviews: [word('2026-09-01T01:00:00Z'), word('2026-09-30T01:00:00Z', { practice: true })] });
    expect(day(practiceCredit, '2026-09-30')?.knownWords ?? 0).toBe(0);
    const practiceBetween = facts({
      reviews: [word('2026-09-01T01:00:00Z'), word('2026-09-28T01:00:00Z', { practice: true }), word('2026-09-30T01:00:00Z')],
    });
    expect(day(practiceBetween, '2026-09-30')?.knownWords ?? 0).toBe(0);
  });

  it('credits a word once ever', () => {
    const f = facts({
      reviews: [word('2026-08-01T01:00:00Z'), word('2026-08-25T01:00:00Z'), word('2026-10-01T01:00:00Z')],
    });
    const total = [...earnedByDay(f, localDay).values()].reduce((sum, d) => sum + d.knownWords, 0);
    expect(total).toBe(COIN_RATES.knownWord);
  });

  it('credits a mark on its day, and the earliest of mark and review wins', () => {
    const marked = facts({ wordMarks: [{ wordId: 7, at: '2026-09-10T01:00:00Z' }] });
    expect(day(marked, '2026-09-10')?.knownWords).toBe(2);

    const reviewFirst = facts({
      reviews: [word('2026-08-01T01:00:00Z'), word('2026-08-25T01:00:00Z')],
      wordMarks: [{ wordId: 7, at: '2026-09-10T01:00:00Z' }],
    });
    expect(day(reviewFirst, '2026-08-25')?.knownWords).toBe(2);
    expect(day(reviewFirst, '2026-09-10')).toBeUndefined();

    const markFirst = facts({
      reviews: [word('2026-08-01T01:00:00Z'), word('2026-09-25T01:00:00Z')],
      wordMarks: [{ wordId: 7, at: '2026-08-10T01:00:00Z' }],
    });
    expect(day(markFirst, '2026-08-10')?.knownWords).toBe(2);
    expect(day(markFirst, '2026-09-25')?.knownWords).toBe(0);
  });

  it('removes only the mark credit when a word is unmarked: a review credit stays', () => {
    const reviews = [word('2026-08-01T01:00:00Z'), word('2026-09-25T01:00:00Z')];
    const withMark = facts({ reviews, wordMarks: [{ wordId: 7, at: '2026-08-10T01:00:00Z' }] });
    const unmarked = facts({ reviews });
    expect(day(withMark, '2026-08-10')?.knownWords).toBe(2);
    expect(day(unmarked, '2026-08-10')).toBeUndefined();
    // The review credit comes back on its own day.
    expect(day(unmarked, '2026-09-25')?.knownWords).toBe(2);
  });

  it('caps marks at 10 文 a day and known words at 20 a day', () => {
    const marks = Array.from({ length: 30 }, (_, i) => ({ wordId: 1000 + i, at: '2026-10-05T01:00:00Z' }));
    expect(day(facts({ wordMarks: marks }), '2026-10-05')?.knownWords).toBe(SOURCE_CAPS.knownMark);
    // Review credits for 15 words are 30 文, capped at 20.
    const reviews = Array.from({ length: 15 }, (_, i) => [
      word('2026-08-01T01:00:00Z', { wordId: 2000 + i }),
      word('2026-10-05T01:00:00Z', { wordId: 2000 + i }),
    ]).flat();
    expect(day(facts({ reviews }), '2026-10-05')?.knownWords).toBe(SOURCE_CAPS.knownWord);
    // Reviews plus marks together stay under the same 20.
    expect(day(facts({ reviews, wordMarks: marks }), '2026-10-05')?.knownWords).toBe(SOURCE_CAPS.knownWord);
  });
});

describe('determinism', () => {
  it('gives the same coins for the same facts in any order', () => {
    const reviews: CoinReview[] = [
      review('2026-09-01T01:00:00Z', { mode: 'flashcard', wordId: 7, grade: 4 }),
      review('2026-09-25T01:00:00Z', { mode: 'flashcard', wordId: 7, grade: 4 }),
      review('2026-09-25T01:00:00Z', { mode: 'flashcard', wordId: 7, grade: 3 }),
      review('2026-09-25T02:00:00Z', { practice: true }),
      ...many(7, '2026-09-26T03:00:00Z'),
    ];
    const savedLines = [{ at: '2026-09-25T05:00:00Z' }, { at: '2026-09-26T05:00:00Z' }];
    const wordMarks = [
      { wordId: 8, at: '2026-09-27T05:00:00Z' },
      { wordId: 7, at: '2026-09-24T05:00:00Z' },
    ];
    const forward = earnedByDay(facts({ reviews, savedLines, wordMarks }), localDay);
    const backward = earnedByDay(
      facts({ reviews: [...reviews].reverse(), savedLines: [...savedLines].reverse(), wordMarks: [...wordMarks].reverse() }),
      localDay,
    );
    expect([...backward]).toEqual([...forward]);
  });
});

describe('balance', () => {
  const bought = (price: number) => ({ item: `x${price}`, price, at: '2026-10-01T00:00:00Z' });

  it('is earned minus the prices paid', () => {
    expect(balance(500, [bought(80), bought(150)])).toBe(270);
  });

  it('shows 0 rather than a debt, and takes nothing away', () => {
    expect(balance(100, [bought(80), bought(150)])).toBe(0);
  });
});
