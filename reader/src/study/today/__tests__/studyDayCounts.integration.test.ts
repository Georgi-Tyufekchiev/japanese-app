import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { setDatabase } from '@/services/db/connection';
import { getStudyDayCounts, getStudyDays } from '@/services/db/today';

import { engineDatabase, type SqlEngine } from '../../../db/engine';
import { openTestConnection } from '../../../db/__tests__/wasmSupport';
import { getReviewCounts } from '../calendar';

describe('the review calendar counts like the streak', () => {
  let engine: SqlEngine;

  beforeAll(async () => {
    ({ engine } = await openTestConnection());
    setDatabase(engineDatabase(engine));
    const review = (at: string) =>
      engine.run("INSERT INTO review_log (kanji_id, mode, grade, reviewed_at) VALUES (97, 'flashcard', 4, ?)", [at]);
    const answer = (at: string) =>
      engine.run("INSERT INTO practice_log (format, word_id, correct, answered_at) VALUES ('reading', 1, 1, ?)", [at]);
    // Noon UTC is the same calendar day in every zone but the extremes.
    review('2026-10-05T12:00:00.000Z');
    review('2026-10-05T12:05:00.000Z');
    answer('2026-10-05T12:10:00.000Z');
    answer('2026-10-06T12:00:00.000Z'); // a day with practice only
    review('2026-09-01T12:00:00.000Z'); // before `from`
  });
  afterAll(() => setDatabase(null));

  it('adds practice answers to the reviews of a day, and shows a practice-only day', async () => {
    const counts = await getReviewCounts(new Date('2026-10-01T00:00:00Z'));
    expect([...counts]).toEqual(expect.arrayContaining([['2026-10-05', 3], ['2026-10-06', 1]]));
    expect(counts.size).toBe(2);
  });

  it('has a day exactly when the streak has it as a study day', async () => {
    const counts = await getStudyDayCounts(new Date('2026-09-01T00:00:00Z'));
    expect([...counts.keys()].sort()).toEqual((await getStudyDays()).sort());
  });
});
