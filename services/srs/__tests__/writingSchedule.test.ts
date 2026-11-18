import { LEITNER_BOXES } from '@/types/kanji';

import {
  boxForStability,
  leitnerDueDate,
  memoryForBox,
  scheduleWriting,
  WRITING_DUE_DATE_SQL,
  WRITING_GRADE,
  writingLogGrade,
  writingLoggedHard,
  writingRating,
} from '../writingSchedule';

const at = (day: number, hour = 12) => new Date(2026, 9, day, hour);

describe('writing reviews with FSRS', () => {
  it('rates a pass Good, a pass with a hint Hard and a fail Again', () => {
    expect(writingRating(true, false)).toBe('good');
    expect(writingRating(true, true)).toBe('hard');
    expect(writingRating(false, false)).toBe('again');
    expect(writingRating(false, true)).toBe('again');
  });

  it('logs a pass with a slip as its own grade, read back as Hard; a fail stays a fail', () => {
    expect(writingLogGrade(true, false)).toBe(WRITING_GRADE.pass);
    expect(writingLogGrade(true, true)).toBe(WRITING_GRADE.slip);
    expect(writingLogGrade(false, true)).toBe(WRITING_GRADE.fail);
    expect(writingLoggedHard(WRITING_GRADE.pass, false)).toBe(false);
    expect(writingLoggedHard(WRITING_GRADE.pass, true)).toBe(true);
    expect(writingLoggedHard(WRITING_GRADE.slip, false)).toBe(true);
    expect(writingLoggedHard(WRITING_GRADE.fail, true)).toBe(false);
  });

  it('climbs the boxes with passes spread over time', () => {
    let review = scheduleWriting(null, true, false, at(1));
    const boxes = [review.box];
    let day = 1;
    for (let i = 0; i < 4; i += 1) {
      day += review.interval;
      review = scheduleWriting(review.memory, true, false, new Date(2026, 9, day, 12));
      boxes.push(review.box);
    }
    for (let i = 1; i < boxes.length; i += 1) expect(boxes[i]).toBeGreaterThanOrEqual(boxes[i - 1]);
    expect(boxes[0]).toBeLessThanOrEqual(2);
    expect(boxes[boxes.length - 1]).toBeGreaterThanOrEqual(4);
  });

  it('brings a failed kanji back tomorrow and lowers its box', () => {
    let review = scheduleWriting(null, true, false, at(1));
    review = scheduleWriting(review.memory, true, false, at(1 + review.interval));
    const strong = review;
    const fail = scheduleWriting(strong.memory, false, false, at(25));
    expect(fail).toMatchObject({ interval: 1, dueDate: '2026-10-26' });
    expect(fail.box).toBeLessThanOrEqual(strong.box);
    expect(fail.memory.stability).toBeLessThan(strong.memory.stability);
  });

  it('a hint makes the next review sooner than a clean pass', () => {
    const first = scheduleWriting(null, true, false, at(1));
    expect(scheduleWriting(first.memory, true, true, at(5)).interval).toBeLessThan(
      scheduleWriting(first.memory, true, false, at(5)).interval,
    );
  });
});

describe('boxes', () => {
  it('maps stability to boxes', () => {
    expect([0.5, 2, 6.9, 7, 20, 21, 59, 60, 400].map(boxForStability)).toEqual([1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });

  it('gives each box a memory that maps back to it, keeping the difficulty', () => {
    for (const box of LEITNER_BOXES) {
      const set = memoryForBox(box, at(1), { stability: 50, difficulty: 7.5, state: 2, reps: 4, lapses: 1, lastReview: '' });
      expect(set.box).toBe(box);
      expect(boxForStability(set.memory.stability)).toBe(box);
      expect(set.memory).toMatchObject({ difficulty: 7.5, reps: 4, lapses: 1 });
      expect(set.interval).toBeGreaterThanOrEqual(1);
    }
    expect(memoryForBox(1, at(1)).dueDate).toBe('2026-10-02');
  });

  it('carries old Leitner due dates over, by local calendar day', () => {
    expect(leitnerDueDate(1, at(20, 23).toISOString())).toBe('2026-10-21');
    expect(leitnerDueDate(5, at(1).toISOString())).toBe('2026-10-31');
    expect(WRITING_DUE_DATE_SQL).toContain('COALESCE(wp.due_date');
    expect(WRITING_DUE_DATE_SQL).toContain('WHEN 5 THEN 30');
  });
});
