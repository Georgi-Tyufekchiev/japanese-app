/**
 * Local days as time ranges (docs/db-performance.md D1): over the D0 seed, the old `date(x, 'localtime') = ?` SQL and
 * the range SQL give the same rows, for the days around several `now` values (a normal day, just after midnight, just
 * before midnight) and for every third day of the seed's two years. Also: every timestamp the ranges read has the
 * `toISOString()` shape, and the one-off conversion fixes one that doesn't.
 *
 * Run it under other zones too: `TZ=Pacific/Auckland npx jest localDays`, `TZ=America/Los_Angeles npx jest localDays`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
const { seedLearner, NOW } = require('../__testSupport__/seedLearner');
const { inLocalDay, localDateString, localDayBounds } = require('../../srs/dates');
const { normalizeTimestampsOnce } = require('../timestamps');
const { writingResetAtSql } = require('../tombstones');
const { sqliteAgreesWithJsZone } = require('../__testSupport__/zoneCheck');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const NOWS = [
  NOW,
  new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate(), 0, 0, 30),
  new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate(), 23, 59, 30),
];

/** The local days to compare: around each `now`, then every third day back over the seed's two years. */
function daysToCheck() {
  const days = new Set();
  for (const now of NOWS) {
    for (let back = 0; back < 4; back++) {
      days.add(localDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back, 12)));
    }
  }
  for (let back = 0; back < 760; back += 3) {
    days.add(localDateString(new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - back, 12)));
  }
  return [...days];
}

// Under a TZ= override on Windows SQLite keeps the default zone (see zoneCheck.js): skipped there, the default zone is the check.
const sameZone = sqliteAgreesWithJsZone();
(hasDictionary && sameZone ? describe : describe.skip)('local days as ranges', () => {
  jest.setTimeout(300000);

  beforeAll(async () => {
    mockDb = createNodeDatabase();
    await seedLearner(mockDb);
  });

  const rows = async (sql, ...params) => (await mockDb.getAllAsync(sql, ...params)).map((r) => Object.values(r).join('|'));

  it('has every timestamp in the shape the ranges need', async () => {
    for (const [table, column] of [
      ['review_log', 'reviewed_at'],
      ['srs_cards', 'created_at'],
      ['srs_cards', 'last_reviewed_at'],
    ]) {
      const row = await mockDb.getFirstAsync(
        `SELECT COUNT(*) AS n FROM ${table} WHERE ${column} NOT GLOB '????-??-??T??:??:??.???Z'`,
      );
      expect({ table, column, n: row.n }).toEqual({ table, column, n: 0 });
    }
  });

  it('picks the same review_log rows on every day (all, counted by mode, English -> Japanese, study days)', async () => {
    for (const day of daysToCheck()) {
      const { start } = localDayBounds(day);
      const pairs = [
        [
          `SELECT id FROM review_log WHERE date(reviewed_at, 'localtime') = ? ORDER BY id`,
          `SELECT id FROM review_log WHERE ${inLocalDay('reviewed_at', day)} ORDER BY id`,
        ],
        [
          `SELECT mode, COUNT(*) FROM review_log WHERE date(reviewed_at, 'localtime') = ? AND practice = 0 GROUP BY mode`,
          `SELECT mode, COUNT(*) FROM review_log WHERE ${inLocalDay('reviewed_at', day)} AND practice = 0 GROUP BY mode`,
        ],
        [
          `SELECT COUNT(DISTINCT word_id) FROM review_log WHERE mode = 'produce' AND practice = 0 AND date(reviewed_at, 'localtime') = ?`,
          `SELECT COUNT(DISTINCT word_id) FROM review_log WHERE mode = 'produce' AND practice = 0 AND ${inLocalDay('reviewed_at', day)}`,
        ],
        // Journey: the study days before the day, and those from the day on.
        [
          `SELECT COUNT(DISTINCT date(reviewed_at, 'localtime')) FROM review_log WHERE date(reviewed_at, 'localtime') < ?`,
          `SELECT COUNT(DISTINCT date(reviewed_at, 'localtime')) FROM review_log WHERE reviewed_at < '${start}'`,
        ],
        [
          `SELECT DISTINCT date(reviewed_at, 'localtime') FROM review_log WHERE date(reviewed_at, 'localtime') >= ? ORDER BY 1`,
          `SELECT DISTINCT date(reviewed_at, 'localtime') FROM review_log WHERE reviewed_at >= '${start}' ORDER BY 1`,
        ],
      ];
      for (const [oldSql, newSql] of pairs) {
        expect(await rows(newSql)).toEqual(await rows(oldSql, day));
      }
    }
  });

  it('picks the same cards (made, rated, the sibling checks) on every day', async () => {
    for (const day of daysToCheck()) {
      const pairs = [
        [
          `SELECT id FROM srs_cards c WHERE date(c.created_at, 'localtime') = ? ORDER BY id`,
          `SELECT id FROM srs_cards c WHERE ${inLocalDay('c.created_at', day)} ORDER BY id`,
        ],
        [
          `SELECT id FROM srs_cards c WHERE date(c.last_reviewed_at, 'localtime') = ? ORDER BY id`,
          `SELECT id FROM srs_cards c WHERE ${inLocalDay('c.last_reviewed_at', day)} ORDER BY id`,
        ],
        // notReviewedToday: a card never rated counts as not rated today.
        [
          `SELECT id FROM srs_cards c WHERE (c.last_reviewed_at IS NULL OR date(c.last_reviewed_at, 'localtime') != ?) ORDER BY id`,
          `SELECT id FROM srs_cards c WHERE (c.last_reviewed_at IS NULL OR NOT ${inLocalDay('c.last_reviewed_at', day)}) ORDER BY id`,
        ],
        // productionNewRows: without the IS NULL case, a card never rated is left out in both forms.
        [
          `SELECT id FROM srs_cards c WHERE date(c.last_reviewed_at, 'localtime') != ? ORDER BY id`,
          `SELECT id FROM srs_cards c WHERE NOT ${inLocalDay('c.last_reviewed_at', day)} ORDER BY id`,
        ],
        // notWrittenToday
        [
          `SELECT id FROM srs_cards c WHERE c.kind = 'kanji' AND NOT EXISTS (SELECT 1 FROM review_log r WHERE r.mode = 'writing' AND r.kanji_id = c.ref_id AND date(r.reviewed_at, 'localtime') = ?) ORDER BY id`,
          `SELECT id FROM srs_cards c WHERE c.kind = 'kanji' AND NOT EXISTS (SELECT 1 FROM review_log r WHERE r.mode = 'writing' AND r.kanji_id = c.ref_id AND ${inLocalDay('r.reviewed_at', day)}) ORDER BY id`,
        ],
      ];
      for (const [oldSql, newSql] of pairs) {
        expect(await rows(newSql)).toEqual(await rows(oldSql, day));
      }
    }
  });

  it('counts the writing days the same (started today, written today) for each now', async () => {
    for (const now of NOWS) {
      const iso = now.toISOString();
      const day = localDateString(now);
      const { start } = localDayBounds(day);
      const started = [
        `SELECT COUNT(*) FROM (SELECT MIN(reviewed_at) AS first_review, MAX(practice = 0 AND date(reviewed_at, 'localtime') = date(?, 'localtime')) AS graded_today FROM review_log WHERE mode = 'writing' AND reviewed_at > ${writingResetAtSql('kanji_id')} GROUP BY kanji_id) WHERE date(first_review, 'localtime') = date(?, 'localtime') AND graded_today = 1`,
        `SELECT COUNT(*) FROM (SELECT MIN(reviewed_at) AS first_review, MAX(practice = 0 AND ${inLocalDay('reviewed_at', day)}) AS graded_today FROM review_log WHERE mode = 'writing' AND reviewed_at > ${writingResetAtSql('kanji_id')} GROUP BY kanji_id) WHERE ${inLocalDay('first_review', day)} AND graded_today = 1`,
      ];
      expect(await rows(started[1])).toEqual(await rows(started[0], iso, iso));
      const written = [
        `SELECT COUNT(DISTINCT r.kanji_id) FROM review_log r WHERE r.mode = 'writing' AND r.practice = 0 AND date(r.reviewed_at, 'localtime') = date(?, 'localtime') AND EXISTS (SELECT 1 FROM review_log e WHERE e.mode = 'writing' AND e.kanji_id = r.kanji_id AND date(e.reviewed_at, 'localtime') < date(?, 'localtime') AND e.reviewed_at > ${writingResetAtSql('r.kanji_id')})`,
        `SELECT COUNT(DISTINCT r.kanji_id) FROM review_log r WHERE r.mode = 'writing' AND r.practice = 0 AND ${inLocalDay('r.reviewed_at', day)} AND EXISTS (SELECT 1 FROM review_log e WHERE e.mode = 'writing' AND e.kanji_id = r.kanji_id AND e.reviewed_at < '${start}' AND e.reviewed_at > ${writingResetAtSql('r.kanji_id')})`,
      ];
      expect(await rows(written[1])).toEqual(await rows(written[0], iso, iso));
    }
  });

  it('converts a timestamp of another shape once, and leaves the rest', async () => {
    await mockDb.runAsync(
      `INSERT INTO review_log (kanji_id, word_id, mode, grade, reviewed_at, practice) VALUES (NULL, 1, 'flashcard', 4, '2026-11-19 05:00:00', 0)`,
    );
    expect(await normalizeTimestampsOnce()).toBe(true);
    const row = await mockDb.getFirstAsync(`SELECT reviewed_at FROM review_log WHERE reviewed_at LIKE '2026-11-19_05:00:00%'`);
    expect(row.reviewed_at).toBe('2026-11-19T05:00:00.000Z');
    const bad = await mockDb.getFirstAsync(`SELECT COUNT(*) AS n FROM review_log WHERE reviewed_at NOT GLOB '????-??-??T??:??:??.???Z'`);
    expect(bad.n).toBe(0);
    expect(await normalizeTimestampsOnce()).toBe(false);
  });

  it('converts the writing times the replay compares, once, for a device already converted', async () => {
    await mockDb.runAsync(`INSERT OR REPLACE INTO device_state (key, value) VALUES ('timestampsIso', '1')`);
    await mockDb.runAsync(`DELETE FROM device_state WHERE key = 'timestampsIso2'`);
    await mockDb.runAsync(
      `INSERT INTO writing_progress (kanji_id, box, updated_at, last_review, manual_memory) VALUES (99001, 2, '2026-11-19 05:00:00', '2026-11-19 06:00:00', '{"stability":3,"lastReview":"2026-11-19 07:00:00"}')`,
    );
    expect(await normalizeTimestampsOnce()).toBe(true);
    const row = await mockDb.getFirstAsync('SELECT updated_at, last_review, manual_memory FROM writing_progress WHERE kanji_id = 99001');
    expect(row.updated_at).toBe('2026-11-19T05:00:00.000Z');
    expect(row.last_review).toBe('2026-11-19T06:00:00.000Z');
    expect(JSON.parse(row.manual_memory)).toEqual({ stability: 3, lastReview: '2026-11-19T07:00:00.000Z' });
    expect(await normalizeTimestampsOnce()).toBe(false);
  });
});
