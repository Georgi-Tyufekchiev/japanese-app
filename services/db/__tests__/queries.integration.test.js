/**
 * Runs the real query and backup code against the built assets/dict.db, using Node's built-in SQLite
 * behind a minimal stand-in for expo-sqlite's async API. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');

const DICT_PATH = path.resolve(__dirname, '../../../assets/dict.db');
const hasDictionary = fs.existsSync(DICT_PATH);

/** Mirrors the subset of expo-sqlite's SQLiteDatabase used by services/db. */
function createNodeDatabase() {
  const { DatabaseSync } = require('node:sqlite');
  const { USER_MIGRATIONS } = require('../userSchema');
  const db = new DatabaseSync(':memory:');
  for (const sql of USER_MIGRATIONS) db.exec(sql);
  db.prepare('ATTACH DATABASE ? AS dict').run(DICT_PATH);

  const args = (params) => (params.length === 1 && Array.isArray(params[0]) ? params[0] : params);
  const plain = (row) => (row ? { ...row } : null);
  const api = {
    getAllAsync: async (sql, ...params) => db.prepare(sql).all(...args(params)).map(plain),
    getFirstAsync: async (sql, ...params) => plain(db.prepare(sql).get(...args(params))),
    runAsync: async (sql, ...params) => {
      const result = db.prepare(sql).run(...args(params));
      return { lastInsertRowId: Number(result.lastInsertRowid), changes: Number(result.changes) };
    },
    execAsync: async (sql) => db.exec(sql),
    withExclusiveTransactionAsync: async (task) => {
      db.exec('BEGIN EXCLUSIVE');
      try {
        await task(api);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return api;
}

let mockDb;
jest.mock('../database', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('queries against the built dictionary', () => {
  const queries = require('../queries');
  const backup = require('../backup');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('searches by kanji, kana, romaji and English', async () => {
    expect((await queries.searchKanji('学校')).map((k) => k.literal)).toEqual(expect.arrayContaining(['学', '校']));
    expect((await queries.searchKanji('せい')).slice(0, 5).map((k) => k.literal)).toContain('生');
    expect((await queries.searchKanji('sei')).slice(0, 5).map((k) => k.literal)).toContain('生');
    expect((await queries.searchKanji('water')).slice(0, 5).map((k) => k.literal)).toContain('水');
    expect(await queries.searchKanji('!!!')).toEqual([]);
  });

  it('pages kanji by JLPT level', async () => {
    const first = await queries.getKanjiByJlpt(5, 10, 0);
    const second = await queries.getKanjiByJlpt(5, 10, 10);
    expect(first).toHaveLength(10);
    expect(first.every((k) => k.jlpt === 5 && k.leitnerBox === 1)).toBe(true);
    expect(first.map((k) => k.id)).not.toEqual(expect.arrayContaining(second.map((k) => k.id)));
  });

  it('loads kanji details with reading-bound words, stroke metadata and lookalikes', async () => {
    const details = await queries.getKanjiDetails('日');
    expect(details.id).toBe('日'.codePointAt(0));
    expect(details.strokePaths).toHaveLength(details.strokeCount);
    expect(details.strokeTypes).toHaveLength(details.strokeCount);
    expect(details.strokeStarts[0]).toEqual([expect.any(Number), expect.any(Number)]);
    expect(details.words).toEqual(
      expect.arrayContaining([expect.objectContaining({ word: '毎日', kanjiReading: 'ニチ', readingType: 'on' })]),
    );
    expect(details.lookalikes.map((k) => k.literal)).toContain('目');
    expect(await queries.getKanjiDetails('A')).toBeNull();
  });

  it('searches words and loads word details with furigana and sentences', async () => {
    const [school] = await queries.searchWords('gakkou');
    expect(school.word).toBe('学校');
    expect(school.furigana).toEqual([
      { text: '学', reading: 'がっ' },
      { text: '校', reading: 'こう' },
    ]);
    expect((await queries.searchWords('晴れ')).map((w) => w.word)).toEqual(expect.arrayContaining(['晴れ', '晴れる']));
    expect((await queries.searchWords('school')).length).toBeGreaterThan(0);

    const details = await queries.getWordDetails(school.id);
    expect(details.kanji.map((k) => k.literal)).toEqual(['学', '校']);
    expect(details.sentences.length).toBeGreaterThan(0);
    for (const sentence of details.sentences) expect(sentence.japanese).toContain(sentence.surface);
  });

  it('tracks Leitner progress in the user database', async () => {
    const id = '日'.codePointAt(0);
    await queries.updateLeitnerBox(id, 3);
    const stats = await queries.getDashboardStats();
    expect(stats.totalKanji).toBe(stats.joyoCount + stats.jinmeiyoCount);
    expect(stats.joyoCount).toBe(2136);
    expect(stats.byLeitnerBox.find((b) => b.box === 3).count).toBe(1);
    expect(stats.byLeitnerBox.reduce((sum, b) => sum + b.count, 0)).toBe(stats.totalKanji);
    await expect(queries.updateLeitnerBox(id, 6)).rejects.toThrow(RangeError);
    await expect(queries.updateLeitnerBox(65, 2)).rejects.toThrow(/No kanji/);
  });

  it('round-trips user data through a backup', async () => {
    const id = '晴'.codePointAt(0);
    await queries.updateLeitnerBox(id, 4);
    await mockDb.runAsync(
      "INSERT INTO srs_items (kanji_id, interval, repetition, ease_factor, due_date) VALUES (?, 6, 2, 2.6, '2026-01-01T00:00:00.000Z')",
      id,
    );
    await mockDb.runAsync(
      "INSERT INTO review_log (kanji_id, mode, grade, reviewed_at) VALUES (?, 'writing', 1, '2026-01-01T00:00:00.000Z')",
      id,
    );
    await mockDb.runAsync("INSERT INTO custom_lists (name, created_at) VALUES ('Weather', '2026-01-01')");
    await mockDb.runAsync("INSERT INTO kanji_list_items (list_id, kanji_id, added_at) VALUES (1, ?, '2026-01-01')", id);
    const snapshot = await backup.createUserDataSnapshot();

    mockDb = createNodeDatabase();
    const result = await backup.importUserDataFromJson(
      JSON.stringify({ ...snapshot, customSentences: [{ literal: '俠', sentenceJa: 'x', sentenceEn: 'y' }] }),
    );
    expect(result).toMatchObject({ leitner: 1, srsItems: 1, reviewLog: 1, customLists: 1, unknownLiterals: ['俠'] });
    expect((await queries.getKanjiDetails('晴')).leitnerBox).toBe(4);
    const restored = await backup.createUserDataSnapshot();
    expect(restored.customLists).toEqual([{ name: 'Weather', createdAt: '2026-01-01', kanji: ['晴'] }]);
    expect(restored.reviewLog).toEqual(snapshot.reviewLog);
  });

  it('migrates Stage 1 progress (sequential ids) into the user database, idempotently', async () => {
    const { copyLegacyProgressAsync } = require('../legacyImport');
    await mockDb.execAsync(`
      ATTACH DATABASE ':memory:' AS legacy;
      CREATE TABLE legacy.kanji (id INTEGER PRIMARY KEY, literal TEXT, leitner_box INTEGER);
      CREATE TABLE legacy.srs_items (id INTEGER PRIMARY KEY, kanji_id INTEGER, interval INTEGER,
        repetition INTEGER, ease_factor REAL, due_date TEXT);
      CREATE TABLE legacy.custom_sentences (id INTEGER PRIMARY KEY, kanji_id INTEGER, sentence_ja TEXT, sentence_en TEXT);
      CREATE TABLE legacy.custom_lists (id INTEGER PRIMARY KEY, name TEXT, created_at TEXT);
      CREATE TABLE legacy.kanji_list_items (list_id INTEGER, kanji_id INTEGER);
      INSERT INTO legacy.kanji VALUES (1, '日', 3), (2, '晴', 1);
      INSERT INTO legacy.srs_items VALUES (1, 2, 6, 2, 2.6, '2026-01-01T00:00:00.000Z');
      INSERT INTO legacy.custom_sentences VALUES (1, 1, '日が昇る。', 'The sun rises.');
      INSERT INTO legacy.custom_lists VALUES (7, 'Weather', '2026-01-01');
      INSERT INTO legacy.kanji_list_items VALUES (7, 2);
    `);
    await copyLegacyProgressAsync(mockDb);
    await copyLegacyProgressAsync(mockDb); // re-run after a crash before deletion must not duplicate

    const snapshot = await backup.createUserDataSnapshot();
    expect(snapshot.leitner.map((l) => [l.literal, l.box])).toEqual([['日', 3]]);
    expect(snapshot.srsItems.map((s) => s.literal)).toEqual(['晴']);
    expect(snapshot.customSentences.map((s) => s.literal)).toEqual(['日']);
    expect(snapshot.customLists).toEqual([{ name: 'Weather', createdAt: '2026-01-01', kanji: ['晴'] }]);
  });

  it('leaves data untouched when a restore fails part-way', async () => {
    await queries.updateLeitnerBox('日'.codePointAt(0), 5);
    const bad = JSON.stringify({
      format: 'kanjiapp-backup',
      version: 2,
      exportedAt: '2026-01-01',
      leitner: [],
      srsItems: [],
      reviewLog: [{ literal: '日', mode: 'writing', grade: 1, reviewedAt: '2026-01-01', durationMs: null }],
      customSentences: [],
      customLists: [],
    });
    mockDb.execAsync('CREATE TRIGGER fail BEFORE INSERT ON review_log BEGIN SELECT RAISE(ABORT, "boom"); END;');
    await expect(backup.importUserDataFromJson(bad)).rejects.toThrow(/boom/);
    expect((await queries.getKanjiDetails('日')).leitnerBox).toBe(5);
  });
});
