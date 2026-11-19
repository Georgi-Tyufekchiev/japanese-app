/**
 * Replays in bulk (docs/db-performance.md D3): over the D0 seed (plus the special cases below), the bulk replays of
 * flashcards and writing leave every column of `srs_cards` and `writing_progress` exactly as the per-card replays did
 * (`__testSupport__/perCardReplays.js`, the old code ported verbatim), for every entry point: a replay after a sync, a
 * rebuild of the cards without a memory, and a recompute. Also: the bulk grouping of the log gives each card what
 * `loggedReviews` gives it.
 *
 * Time zones matter (a due date is a local day): run it under other zones too,
 * `TZ=Pacific/Auckland npx jest replayBulk`, `TZ=America/Los_Angeles npx jest replayBulk`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
const { seedLearner } = require('../__testSupport__/seedLearner');
const old = require('../__testSupport__/perCardReplays');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const TABLES = [
  ['srs_cards', 'id'],
  ['writing_progress', 'kanji_id'],
];

/** Every column of both tables, with each value's SQLite type. */
async function capture() {
  const out = {};
  for (const [table, order] of TABLES) {
    const cols = (await mockDb.getAllAsync(`PRAGMA table_info(${table})`)).map((c) => c.name);
    const types = cols.map((c) => `typeof(${c}) AS "type of ${c}"`).join(', ');
    out[table] = await mockDb.getAllAsync(`SELECT *, ${types} FROM ${table} ORDER BY ${order}`);
  }
  return out;
}

/** The first rows of `table` that differ between two captures, as readable lines. */
function differences(a, b) {
  const lines = [];
  for (const [table] of TABLES) {
    if (a[table].length !== b[table].length) lines.push(`${table}: ${a[table].length} rows against ${b[table].length}`);
    a[table].forEach((row, i) => {
      if (lines.length < 6 && JSON.stringify(row) !== JSON.stringify(b[table][i])) {
        lines.push(`${table}[${i}]: ${JSON.stringify(row).slice(0, 400)} against ${JSON.stringify(b[table][i]).slice(0, 400)}`);
      }
    });
  }
  return lines;
}

const changedRows = (before, after) =>
  TABLES.reduce((n, [table]) => n + after[table].filter((row, i) => JSON.stringify(row) !== JSON.stringify(before[table][i])).length, 0);

/** The cases of the doc that the seed holds no pair of, and a way to give cards and kanji no memory. */
async function prepare(extra) {
  // A hand-changed box after the last review (no manual memory kept), and more reps than the log holds.
  await mockDb.runAsync(
    "UPDATE writing_progress SET updated_at = '2999-01-01T00:00:00.000Z' WHERE manual_memory IS NULL AND kanji_id % 41 = 0",
  );
  await mockDb.runAsync('UPDATE writing_progress SET reps = reps + 50 WHERE kanji_id % 53 = 1');
  // A manual memory made after a Back to New, and one made before it (the replay starts from nothing).
  const tombstones = await mockDb.getAllAsync("SELECT key, deleted_at FROM sync_tombstones WHERE entity = 'writing' ORDER BY key LIMIT 4");
  const manual = (lastReview) => JSON.stringify({ stability: 9, difficulty: 4.5, state: 2, reps: 2, lapses: 0, lastReview });
  const at = (iso, ms) => new Date(Date.parse(iso) + ms).toISOString();
  for (const [i, t] of tombstones.entries()) {
    const lastReview = i % 2 === 0 ? at(t.deleted_at, 3600000) : at(t.deleted_at, -86400000 * 5);
    await mockDb.runAsync('UPDATE writing_progress SET manual_memory = ? WHERE kanji_id = ?', manual(lastReview), t.key.codePointAt(0));
  }
  // One with no due date.
  await mockDb.runAsync('UPDATE writing_progress SET due_date = NULL WHERE kanji_id % 59 = 3');
  if (!extra) return;
  await extra();
}

/** Cards and kanji without a memory (restored from an old backup), some with no log at all, with boxes of every kind. */
async function withoutMemory() {
  await mockDb.runAsync('UPDATE srs_cards SET stability = NULL, difficulty = NULL, state = NULL WHERE id % 6 = 0');
  const card = (kind, refId, interval, lastReviewedAt) =>
    mockDb.runAsync(
      `INSERT INTO srs_cards (kind, ref_id, repetition, interval, ease_factor, due_date, lapses, created_at, last_reviewed_at)
       VALUES (?, ?, 3, ?, 2.5, '2026-12-01', 0, '2026-10-01T09:00:00.000Z', ?)`,
      kind,
      refId,
      interval,
      lastReviewedAt,
    );
  await card('kanji', 0x20000, 12, null);
  await card('word', 987654321, 0, '2026-11-01T09:00:00.000Z');
  await card('wordprod', 987654322, 40, null);
  await mockDb.runAsync(
    'UPDATE writing_progress SET stability = NULL, difficulty = NULL, state = NULL, last_review = NULL, reps = 0, lapses = 0 WHERE kanji_id % 5 = 0',
  );
  await mockDb.runAsync('UPDATE writing_progress SET box = 1 WHERE stability IS NULL AND kanji_id % 10 = 0');
  await mockDb.runAsync('UPDATE writing_progress SET box = 5 WHERE stability IS NULL AND kanji_id % 20 = 5');
  for (const [id, box] of [
    [0x20001, 3],
    [0x20002, 1],
    [0x20003, 5],
  ]) {
    await mockDb.runAsync(
      "INSERT INTO writing_progress (kanji_id, box, updated_at) VALUES (?, ?, '2026-11-10T08:00:00.000Z')",
      id,
      box,
    );
  }
}

/** A few cards and kanji without a memory (the case of a launch after one change: each reads its own log). */
async function fewWithoutMemory() {
  await mockDb.runAsync('UPDATE srs_cards SET stability = NULL, difficulty = NULL, state = NULL WHERE id % 700 = 5');
  await mockDb.runAsync(
    'UPDATE writing_progress SET stability = NULL, difficulty = NULL, state = NULL, last_review = NULL, reps = 0 WHERE kanji_id % 300 = 7',
  );
  await mockDb.runAsync("INSERT INTO writing_progress (kanji_id, box, updated_at) VALUES (131075, 2, '2026-11-10T08:00:00.000Z')");
}

const SCENARIOS = [
  {
    name: 'rebuildFlashcardMemory (a few cards)',
    extra: fewWithoutMemory,
    minChanged: 3,
    run: (m) => m.flashcards.rebuildFlashcardMemory(),
    reference: (db) => old.rebuildFlashcardMemory(db),
  },
  {
    name: 'rebuildWritingMemory (a few kanji)',
    extra: fewWithoutMemory,
    minChanged: 3,
    run: (m) => m.writing.rebuildWritingMemory(),
    reference: (db) => old.rebuildWritingMemory(db),
  },
  { name: 'replayFlashcardsAfterSync', minChanged: 1000, run: (m) => m.flashcards.replayFlashcardsAfterSync(), reference: (db) => old.replayFlashcardsAfterSync(db) },
  { name: 'replayWritingAfterSync', minChanged: 500, run: (m) => m.writing.replayWritingAfterSync(), reference: (db) => old.replayWritingAfterSync(db) },
  {
    name: 'rebuildFlashcardMemory (recompute)',
    minChanged: 1000,
    run: (m) => m.flashcards.rebuildFlashcardMemory({ recompute: true }),
    reference: (db) => old.rebuildFlashcardMemory(db, { recompute: true }),
  },
  {
    name: 'rebuildWritingMemory (recompute)',
    minChanged: 500,
    run: (m) => m.writing.rebuildWritingMemory({ recompute: true }),
    reference: (db) => old.rebuildWritingMemory(db, { recompute: true }),
  },
  {
    name: 'rebuildFlashcardMemory (cards without a memory)',
    extra: withoutMemory,
    minChanged: 100,
    run: (m) => m.flashcards.rebuildFlashcardMemory(),
    reference: (db) => old.rebuildFlashcardMemory(db),
  },
  {
    name: 'rebuildWritingMemory (kanji without a memory)',
    extra: withoutMemory,
    minChanged: 100,
    run: (m) => m.writing.rebuildWritingMemory(),
    reference: (db) => old.rebuildWritingMemory(db),
  },
  {
    name: 'a replay after memories without a memory (sync after restore)',
    extra: withoutMemory,
    minChanged: 1000,
    run: async (m) => [await m.flashcards.replayFlashcardsAfterSync(), await m.writing.replayWritingAfterSync()],
    reference: async (db) => [await old.replayFlashcardsAfterSync(db), await old.replayWritingAfterSync(db)],
  },
];

(hasDictionary ? describe : describe.skip)('bulk replays', () => {
  jest.setTimeout(300000);
  let seed;
  let start;
  const modules = () => ({ flashcards: require('../flashcards'), writing: require('../writing') });

  beforeAll(async () => {
    mockDb = createNodeDatabase();
    seed = await seedLearner(mockDb);
    await mockDb.execAsync('CREATE TABLE snap_cards AS SELECT * FROM srs_cards; CREATE TABLE snap_writing AS SELECT * FROM writing_progress;');
    start = await capture();
  });

  async function restore() {
    await mockDb.execAsync(
      `DELETE FROM srs_cards; INSERT INTO srs_cards SELECT * FROM snap_cards;
       DELETE FROM writing_progress; INSERT INTO writing_progress SELECT * FROM snap_writing;
       UPDATE sqlite_sequence SET seq = (SELECT MAX(id) FROM snap_cards) WHERE name = 'srs_cards';`,
    );
  }

  it('starts from the seed with its special cases', async () => {
    expect(start.srs_cards).toHaveLength(seed.counts.cards);
    const tombstones = await mockDb.getFirstAsync("SELECT COUNT(*) AS n FROM sync_tombstones WHERE entity = 'writing'");
    expect(tombstones.n).toBeGreaterThan(3);
    const manual = await mockDb.getFirstAsync('SELECT COUNT(*) AS n FROM writing_progress WHERE manual_memory IS NOT NULL');
    expect(manual.n).toBeGreaterThan(3);
    // A card with fewer logged reviews than its repetition, and a word card made again after its reviews.
    const fewer = await mockDb.getFirstAsync(
      `SELECT COUNT(*) AS n FROM srs_cards c WHERE c.kind = 'word' AND c.repetition >
         (SELECT COUNT(*) FROM review_log r WHERE r.mode = 'flashcard' AND r.word_id = c.ref_id AND r.reviewed_at >= c.created_at)`,
    );
    expect(fewer.n).toBeGreaterThan(0);
    const again = await mockDb.getFirstAsync(
      `SELECT COUNT(*) AS n FROM srs_cards c WHERE c.kind = 'word' AND
         (SELECT COUNT(*) FROM review_log r WHERE r.mode = 'flashcard' AND r.word_id = c.ref_id AND r.reviewed_at < c.created_at) > 0`,
    );
    expect(again.n).toBeGreaterThan(0);
    // A kanji whose writing failed after its card's last review.
    const failed = await mockDb.getFirstAsync(
      `SELECT COUNT(*) AS n FROM srs_cards c WHERE c.kind = 'kanji' AND EXISTS
         (SELECT 1 FROM review_log r WHERE r.mode = 'writing' AND r.kanji_id = c.ref_id AND r.grade = 0
            AND r.reviewed_at > (SELECT MAX(f.reviewed_at) FROM review_log f WHERE f.mode = 'flashcard' AND f.kanji_id = c.ref_id))`,
    );
    expect(failed.n).toBeGreaterThan(0);
  });

  for (const scenario of SCENARIOS) {
    it(`gives the same memories: ${scenario.name}`, async () => {
      await restore();
      await prepare(scenario.extra);
      const before = await capture();
      const expectedResult = await scenario.reference(mockDb);
      const expected = await capture();

      await restore();
      await prepare(scenario.extra);
      expect(differences(before, await capture())).toEqual([]);
      const result = await scenario.run(modules());
      const actual = await capture();

      expect(result).toEqual(expectedResult);
      expect(differences(expected, actual)).toEqual([]);
      // The replay did something (so the comparison is not of two untouched tables).
      expect(changedRows(before, expected)).toBeGreaterThanOrEqual(scenario.minChanged);
    });
  }

  it('leaves the other tables alone', async () => {
    const counts = async () => {
      const names = (await mockDb.getAllAsync("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'snap_%' AND name NOT IN ('srs_cards', 'writing_progress')")).map((t) => t.name);
      const out = {};
      for (const name of names) out[name] = (await mockDb.getFirstAsync(`SELECT COUNT(*) AS n, TOTAL(rowid) AS s FROM "${name}"`).catch(() => null)) ?? null;
      return out;
    };
    await restore();
    const before = await counts();
    await modules().flashcards.replayFlashcardsAfterSync();
    await modules().writing.replayWritingAfterSync();
    expect(await counts()).toEqual(before);
  });

  it('groups the log for every card as loggedReviews does', async () => {
    await restore();
    await withoutMemory();
    const { flashcards } = modules();
    const cards = await mockDb.getAllAsync('SELECT id, kind, ref_id, created_at FROM srs_cards ORDER BY id');
    const grouped = await flashcards.loggedReviewsByCard(mockDb, cards);
    const mismatches = [];
    for (const card of cards) {
      const one = await old.loggedReviews(mockDb, card.kind, card.ref_id, card.created_at);
      const direct = await flashcards.loggedReviews(mockDb, card.kind, card.ref_id, card.created_at);
      if (JSON.stringify(direct) !== JSON.stringify(one)) mismatches.push(`loggedReviews ${card.kind}:${card.ref_id}`);
      if (JSON.stringify(grouped.get(card.id) ?? []) !== JSON.stringify(one)) mismatches.push(`bulk ${card.kind}:${card.ref_id}`);
    }
    expect(mismatches).toEqual([]);
    // The cards of the special cases really have different logs.
    const lengths = new Set(cards.map((c) => (grouped.get(c.id) ?? []).length));
    expect(lengths.size).toBeGreaterThan(3);
    expect(cards.some((c) => c.kind === 'wordprod' && (grouped.get(c.id) ?? []).length > 0)).toBe(true);
  });

  it('reads a few cards and kanji from their own log, the same', async () => {
    await restore();
    const { flashcards, writing } = modules();
    const cards = await mockDb.getAllAsync(
      "SELECT id, kind, ref_id, created_at FROM srs_cards WHERE id % 211 = 3 OR kind = 'wordprod' AND id % 40 = 1 LIMIT 24",
    );
    expect(cards.length).toBeGreaterThan(5);
    const some = await flashcards.loggedReviewsByCard(mockDb, cards);
    const bulk = await flashcards.loggedReviewsByCard(mockDb, [
      ...cards,
      ...(await mockDb.getAllAsync('SELECT id, kind, ref_id, created_at FROM srs_cards WHERE id % 97 = 5 LIMIT 40')),
    ]);
    for (const card of cards) expect(some.get(card.id)).toEqual(bulk.get(card.id));
    const ids = (await mockDb.getAllAsync('SELECT kanji_id FROM writing_progress WHERE kanji_id % 41 = 5 LIMIT 20')).map((r) => r.kanji_id);
    const own = await writing.loggedWritingReviews(mockDb, ids);
    const all = await writing.loggedWritingReviews(mockDb);
    expect(ids.length).toBeGreaterThan(5);
    for (const id of ids) expect(own.get(id)).toEqual(all.get(id));
  });

  it('groups the writing log by kanji as the per-kanji query reads it', async () => {
    const { writing } = modules();
    const grouped = await writing.loggedWritingReviews(mockDb);
    const ids = (await mockDb.getAllAsync("SELECT DISTINCT kanji_id FROM review_log WHERE mode = 'writing'")).map((r) => r.kanji_id);
    expect(grouped.size).toBe(ids.length);
    const mismatches = [];
    for (const id of ids) {
      const rows = await mockDb.getAllAsync(
        "SELECT grade, reviewed_at, hint_used FROM review_log WHERE mode = 'writing' AND kanji_id = ? ORDER BY reviewed_at, id",
        id,
      );
      if (JSON.stringify(grouped.get(id)) !== JSON.stringify(rows)) mismatches.push(id);
    }
    expect(mismatches).toEqual([]);
  });
});
