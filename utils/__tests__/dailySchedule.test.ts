import type { DailyResult } from '@/types/daily';
import { isDone, playedOn, puzzleDay, puzzlesWaiting } from '@/utils/daily/schedule';

// Noon local time, so the day doesn't depend on the time zone the tests run in.
const at = (day: string) => new Date(`${day}T12:00:00`).toISOString();

const result = (extra: Partial<DailyResult>): DailyResult => ({
  game: 'crossword',
  day: '2026-11-04',
  level: 4,
  solved: false,
  score: null,
  result: '{}',
  finishedAt: null,
  updatedAt: at('2026-11-04'),
  ...extra,
});

describe('puzzles that wait', () => {
  it("starts on today's puzzle", () => {
    expect(puzzleDay([], 'crossword', 4, '2026-11-04')).toBe('2026-11-04');
  });

  it('keeps an unfinished puzzle, however many days go by', () => {
    const rows = [result({ updatedAt: at('2026-11-04') })];
    expect(puzzleDay(rows, 'crossword', 4, '2026-11-20')).toBe('2026-11-04');
  });

  it("shows a puzzle finished today as today's, and moves on the next day played", () => {
    const rows = [result({ finishedAt: at('2026-11-04'), solved: true })];
    expect(puzzleDay(rows, 'crossword', 4, '2026-11-04')).toBe('2026-11-04');
    expect(puzzleDay(rows, 'crossword', 4, '2026-11-05')).toBe('2026-11-05');
  });

  it("doesn't waste skipped days: after a week away the next puzzle is the one after the last", () => {
    const rows = [result({ finishedAt: at('2026-11-04'), solved: true })];
    expect(puzzleDay(rows, 'crossword', 4, '2026-11-12')).toBe('2026-11-05');
    expect(puzzlesWaiting('2026-11-05', '2026-11-12')).toBe(7);
    expect(puzzlesWaiting('2026-11-12', '2026-11-12')).toBe(0);
  });

  it('moves on after a loss too (finished is done)', () => {
    const rows = [result({ game: 'nakama', finishedAt: at('2026-11-04') })];
    expect(puzzleDay(rows, 'nakama', 4, '2026-11-06')).toBe('2026-11-05');
  });

  it('moves on from a Hive at 一人前 never ended, by the day it was last played', () => {
    const rows = [result({ game: 'hive', solved: true, updatedAt: at('2026-11-04') })];
    expect(isDone(rows[0])).toBe(true);
    expect(puzzleDay(rows, 'hive', 4, '2026-11-04')).toBe('2026-11-04');
    expect(puzzleDay(rows, 'hive', 4, '2026-11-05')).toBe('2026-11-05');
    expect(isDone(result({ game: 'hive' }))).toBe(false);
  });

  it('follows the latest puzzle played, after catching up with Next', () => {
    const rows = [
      result({ day: '2026-11-04', finishedAt: at('2026-11-10'), solved: true }),
      result({ day: '2026-11-05', updatedAt: at('2026-11-10') }),
    ];
    expect(puzzleDay(rows, 'crossword', 4, '2026-11-11')).toBe('2026-11-05');
  });

  it('keeps each level and game apart', () => {
    const rows = [result({ level: 5, finishedAt: at('2026-11-04') }), result({ game: 'wado', level: 4 })];
    expect(puzzleDay(rows, 'crossword', 4, '2026-11-08')).toBe('2026-11-08');
    expect(puzzleDay(rows, 'crossword', 5, '2026-11-08')).toBe('2026-11-05');
    expect(puzzleDay(rows, 'wado', 4, '2026-11-08')).toBe('2026-11-04');
  });

  it('counts a result on the day it was played', () => {
    expect(playedOn(result({ day: '2026-11-04', finishedAt: at('2026-11-09'), updatedAt: at('2026-11-09') }))).toBe('2026-11-09');
    expect(playedOn(result({ updatedAt: at('2026-11-07') }))).toBe('2026-11-07');
  });
});
