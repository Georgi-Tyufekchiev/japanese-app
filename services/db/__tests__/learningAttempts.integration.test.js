/** Privacy-safe offline learning report. */
/** @jest-environment node */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

(hasDictionary ? describe : describe.skip)('learning attempts report', () => {
  const { getLearningAttempts } = require('../learningAttempts');
  const at = (day, hour = 12) => new Date(2026, 10, day, hour);
  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('returns anonymized daily attempts, exact retention, misses, and review metadata', async () => {
    // Unknown/restored ids and malformed grammar ids are useful for correlation, but must never be exported.
    await mockDb.runAsync(
      "INSERT INTO practice_log (format, word_id, correct, answered_at) VALUES ('reading', 987654, 1, ?)",
      at(1).toISOString(),
    );
    await mockDb.runAsync(
      "INSERT INTO practice_log (format, word_id, correct, answered_at) VALUES ('reading', 987654, 0, ?)",
      at(2).toISOString(),
    );
    await mockDb.runAsync(
      "INSERT INTO practice_log (format, word_id, correct, answered_at) VALUES ('reading', 987654, 1, ?)",
      at(3).toISOString(),
    );
    await mockDb.runAsync(
      "INSERT INTO practice_log (format, pattern_id, correct, answered_at) VALUES ('grammar', 'unknown-restored-secret', 0, ?)",
      at(4).toISOString(),
    );
    await mockDb.runAsync(
      "INSERT INTO review_log (kanji_id, mode, grade, reviewed_at, duration_ms, hint_used, practice) VALUES (987654, 'writing', 0, ?, 150000, 1, 0)",
      at(5).toISOString(),
    );
    const report = await getLearningAttempts(at(14));
    expect(report.window).toMatchObject({ startDay: '2026-11-01', endDay: '2026-11-14', days: 14 });
    expect(report.metrics.retention['1']).toMatchObject({ eligible: 1, retained: 0, rate: 0 });
    expect(report.metrics).toMatchObject({
      misses: 3,
      recurringMisses: { count: 0, eligibleMisses: 1, rate: 0 },
      recoveredAfterMiss: { count: 1, eligibleMisses: 1, rate: 1 },
    });
    expect(report.attempts.find((a) => a.feature === 'writing')).toMatchObject({
      practice: false,
      durationMs: 150000,
      durationLong: true,
      hintUsed: true,
    });
    expect(report.attempts.find((a) => a.feature === 'grammar')).toBeDefined();
    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain('987654');
    expect(serialized).not.toContain('unknown-restored-secret');
    expect(serialized).not.toContain('2026-11-01T');
    expect(report.attempts.filter((a) => a.feature === 'reading').map((a) => a.token)).toEqual([
      'item-1',
      'item-1',
      'item-1',
    ]);
  });

  it('distinguishes Again from Hard, keeps retries and measures exact local-day gaps', async () => {
    const grade = (day, quality, hour = 12) =>
      mockDb.runAsync(
        "INSERT INTO review_log (word_id, mode, grade, reviewed_at) VALUES (123, 'flashcard', ?, ?)",
        quality,
        at(day, hour).toISOString(),
      );
    await grade(0, 4);
    await grade(1, 1);
    await grade(1, 4, 13);
    await grade(2, 3);
    await grade(5, 4);
    await grade(12, 1);
    await grade(14, 4, 16);
    const r = await getLearningAttempts(at(14));
    expect(r.attempts.map((a) => [a.correct, a.firstOfDay])).toEqual([
      [false, true],
      [true, false],
      [true, true],
      [true, true],
      [false, true],
    ]);
    expect(r.metrics.retention).toEqual({
      1: { eligible: 0, retained: 0, rate: null },
      3: { eligible: 1, retained: 1, rate: 1 },
      7: { eligible: 1, retained: 0, rate: 0 },
    });
    expect(r.metrics.recurringMisses.count).toBe(1);
    expect(r.metrics.recoveredAfterMiss).toMatchObject({ count: 1, eligibleMisses: 1 });
  });
});
