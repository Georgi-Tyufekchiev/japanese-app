import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { setDatabase } from '@/services/db/connection';
import type { Database } from '@/services/db/dbTypes';

import { engineDatabase } from '../../db/engine';
import { openTestConnection } from '../../db/__tests__/wasmSupport';
import { coinStatus, loadCoinFacts } from '../coinFacts';

// The facts query over the reader's own database (SQLite WebAssembly, the real user schema).
describe('coin facts', () => {
  let db: Database;
  beforeAll(async () => {
    db = engineDatabase((await openTestConnection()).engine);
    setDatabase(db);
  });
  afterAll(() => setDatabase(null));

  it('reads reviews, marks and saved lines, and a missing daily_results is no source', async () => {
    await db.runAsync(
      `INSERT INTO review_log (kanji_id, word_id, mode, grade, reviewed_at, practice) VALUES
         (26085, NULL, 'writing', 1, '2026-10-01T01:00:00.000Z', 0),
         (NULL, 100, 'flashcard', 4, '2026-09-01T01:00:00.000Z', 0),
         (NULL, 100, 'flashcard', 4, '2026-10-01T02:00:00.000Z', 0),
         (26085, NULL, 'writing', 0, '2026-10-01T03:00:00.000Z', 1)`,
      [],
    );
    await db.runAsync("INSERT INTO word_states (word_id, state, updated_at) VALUES (200, 'known', '2026-10-02T01:00:00.000Z'), (201, 'unknown', '2026-10-02T01:00:00.000Z')", []);
    await db.runAsync(
      "INSERT INTO mined_sentences (key, text, source_kind, source_ref, created_at, updated_at) VALUES ('a', 'こんにちは', 'youtube', 'x', '2026-10-02T04:00:00.000Z', '2026-10-02T04:00:00.000Z')",
      [],
    );

    const facts = await loadCoinFacts();
    expect(facts.reviews).toHaveLength(4);
    expect(facts.reviews.filter((r) => r.practice)).toHaveLength(1);
    expect(facts.reviews.find((r) => r.wordId === 100 && !r.practice)).toMatchObject({ mode: 'flashcard', grade: 4 });
    expect(facts.wordMarks).toEqual([{ wordId: 200, at: '2026-10-02T01:00:00.000Z' }]);
    expect(facts.savedLines).toEqual([{ at: '2026-10-02T04:00:00.000Z' }]);
    expect(facts.dailies).toEqual([]);

    // 3 reviews' worth of work on 1 Oct (writing, flashcard, flashcard) + a word known by review (30 days) = 3 + 2;
    // 2 Oct: a saved line (2) and a marked word (2). The practice miss is a third of a coin, rounded down.
    const status = coinStatus(facts, [{ item: 'moss-stone', price: 3, at: '2026-10-03T00:00:00Z' }], new Date('2026-10-02T12:00:00'));
    expect(status.earned).toBe(9);
    expect(status.balance).toBe(6);
    expect(status.today).toMatchObject({ savedLines: 2, knownWords: 2, total: 4 });
  });

  it('reads daily_results once: a game solved at several levels is one entry, on the day it was played', async () => {
    const noon = (day: string) => new Date(`${day}T12:00:00`).toISOString();
    await db.runAsync(
      `INSERT INTO daily_results (game, day, level, solved, result, updated_at) VALUES
         ('wado', '2026-10-01', 5, 1, '{}', ?), ('wado', '2026-10-01', 4, 1, '{}', ?), ('wado', '2026-10-01', 3, 0, '{}', ?),
         ('hive', '2026-10-01', 4, 1, '{}', ?), ('hive', '2026-10-02', 4, 0, '{}', ?), ('hive', '2026-10-02', 3, 0, '{}', ?)`,
      [noon('2026-10-01'), noon('2026-10-01'), noon('2026-10-01'), noon('2026-10-01'), noon('2026-10-02'), noon('2026-10-02')],
    );
    // The puzzle of 3 October waited and was solved on the 9th: it pays on the 9th.
    await db.runAsync(
      `INSERT INTO daily_results (game, day, level, solved, result, finished_at, updated_at) VALUES ('nakama', '2026-10-03', 4, 1, '{}', ?, ?)`,
      [noon('2026-10-09'), noon('2026-10-09')],
    );
    expect((await loadCoinFacts()).dailies).toEqual([
      { day: '2026-10-01', solved: true },
      { day: '2026-10-01', solved: true },
      { day: '2026-10-02', solved: false },
      { day: '2026-10-09', solved: true },
    ]);
  });
});
