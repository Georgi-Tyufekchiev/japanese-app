import { describe, expect, it } from 'vitest';

import type { Calibration } from '@/services/srs/calibration';
import type { Word } from '@/types/kanji';

import { keepingUpAnswer, knowAnswer, minutesPhrase, NEXT_WORDS, percentOf, stickingAnswer, type StickingKind } from '../answers';
import { computeCoverage } from '../coverage';

const word = (id: number): Word => ({ id, word: `w${id}`, reading: `r${id}` }) as unknown as Word;

describe('knowAnswer', () => {
  it('is null while nothing was watched', () => {
    expect(knowAnswer(computeCoverage({}, () => false), [])).toBeNull();
  });

  it('gives the share now, the share with the next words and the words themselves', () => {
    const tally = { '1': { a: 4 }, '2': { a: 3 }, '3': { a: 2 }, '4': { a: 1 } };
    const coverage = computeCoverage(tally, (id) => id === 1);
    const top = coverage.gain.map((g) => ({ word: word(g.wordId), lines: g.lines, cumulative: g.cumulative }));
    const answer = knowAnswer(coverage, top)!;
    expect(answer.now).toBeCloseTo(0.4);
    expect(answer.total).toBe(10);
    expect(answer.next.map((n) => n.word.id)).toEqual([2, 3, 4]);
    expect(answer.withNext).toBeCloseTo(1);
  });

  it('lists at most ten words and takes the share after those ten', () => {
    const tally: Record<string, Record<string, number>> = { '0': { a: 50 } };
    for (let id = 1; id <= 15; id++) tally[String(id)] = { a: 20 - id };
    const coverage = computeCoverage(tally, (id) => id === 0);
    const top = coverage.gain.slice(0, 12).map((g) => ({ word: word(g.wordId), lines: g.lines, cumulative: g.cumulative }));
    const answer = knowAnswer(coverage, top)!;
    expect(answer.next).toHaveLength(NEXT_WORDS);
    expect(answer.withNext).toBeCloseTo(coverage.gain[NEXT_WORDS - 1].cumulative);
    expect(answer.withNext).toBeGreaterThan(answer.now);
  });

  it('with everything known there is nothing to list and no change', () => {
    const answer = knowAnswer(computeCoverage({ '1': { a: 3 } }, () => true), [])!;
    expect(answer.next).toEqual([]);
    expect(answer.withNext).toBe(answer.now);
  });
});

const calibration = (counted: number, predicted: number | null, actual: number | null): Calibration => ({
  counted,
  predicted,
  actual,
  logLoss: null,
  rmse: null,
  bins: [],
});
const none = calibration(0, null, null);
const kinds = (over: Partial<Record<StickingKind, Calibration>>): Record<StickingKind, Calibration> => ({
  word: none,
  kanji: none,
  writing: none,
  production: none,
  ...over,
});

describe('stickingAnswer', () => {
  it('is null until a kind has enough reviews', () => {
    expect(stickingAnswer(kinds({ word: calibration(40, 0.88, 0.9) }), 100)).toBeNull();
  });

  it('speaks for word cards, with the others kept for the line beneath', () => {
    const answer = stickingAnswer(kinds({ word: calibration(549, 0.88, 0.96), writing: calibration(138, 0.85, 0.86) }), 100)!;
    expect(answer).toMatchObject({ kind: 'word', remembered: 0.96, expected: 0.88, counted: 549, verdict: 'cautious' });
    expect(answer.others).toEqual([{ kind: 'writing', remembered: 0.86, expected: 0.85 }]);
  });

  it('falls back to the first kind that has enough reviews', () => {
    const answer = stickingAnswer(kinds({ word: calibration(20, 0.9, 0.9), writing: calibration(120, 0.85, 0.7) }), 100)!;
    expect(answer.kind).toBe('writing');
    expect(answer.verdict).toBe('optimistic');
  });
});

const NOW = new Date(2026, 10, 17, 12);
const day = (back: number) => {
  const d = new Date(NOW);
  d.setDate(d.getDate() - back);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const base = { now: NOW, leftToday: 25, minutesToday: 5, streak: 4, forecast: [], forecastMinutes: null };

describe('keepingUpAnswer', () => {
  it('counts the days with a review among the last fourteen, today included', () => {
    const reviewsByDay = new Map([[day(0), 3], [day(1), 9], [day(13), 2], [day(14), 5]]);
    expect(keepingUpAnswer({ ...base, reviewsByDay })).toMatchObject({ days: 3, of: 14, verdict: 'no' });
  });

  it('says yes at ten days and partly at five', () => {
    const days = (n: number) => new Map(Array.from({ length: n }, (_, i) => [day(i), 1] as [string, number]));
    expect(keepingUpAnswer({ ...base, reviewsByDay: days(11) }).verdict).toBe('yes');
    expect(keepingUpAnswer({ ...base, reviewsByDay: days(10) }).verdict).toBe('yes');
    expect(keepingUpAnswer({ ...base, reviewsByDay: days(9) }).verdict).toBe('partly');
    expect(keepingUpAnswer({ ...base, reviewsByDay: days(5) }).verdict).toBe('partly');
    expect(keepingUpAnswer({ ...base, reviewsByDay: days(4) }).verdict).toBe('no');
  });

  it('has its own state for no reviews at all, and for old ones only', () => {
    expect(keepingUpAnswer({ ...base, reviewsByDay: new Map() })).toMatchObject({ days: 0, verdict: 'none' });
    expect(keepingUpAnswer({ ...base, reviewsByDay: new Map([[day(40), 5]]) })).toMatchObject({ days: 0, verdict: 'no' });
  });

  it('summarises the scheduled days: range of reviews and minutes a day', () => {
    const forecast = [6, 13, 9].map((n, i) => ({ date: day(-i - 1), cards: n - 1, writing: 1 }));
    const minutes = [1, 3, 2].map((m, i) => ({ date: day(-i - 1), minutes: m }));
    const answer = keepingUpAnswer({ ...base, reviewsByDay: new Map(), forecast, forecastMinutes: minutes });
    expect(answer.ahead).toEqual({ min: 6, max: 13, minutesPerDay: 2 });
    expect(keepingUpAnswer({ ...base, reviewsByDay: new Map(), forecast: [{ date: day(-1), cards: 0, writing: 0 }] }).ahead).toBeNull();
  });
});

describe('phrases', () => {
  it('rounds shares and minutes the way a person says them', () => {
    expect(percentOf(0.0549)).toBe('5%');
    expect(percentOf(1)).toBe('100%');
    expect(minutesPhrase(0.2)).toBe('under a minute');
    expect(minutesPhrase(0.6)).toBe('about 1 min');
    expect(minutesPhrase(2.4)).toBe('about 2 min');
  });
});
