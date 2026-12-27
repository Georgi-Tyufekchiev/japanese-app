/**
 * Practice's answers with no card (docs/practice.md 5): misses first, today's count, and nothing moves a memory.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

(hasDictionary ? describe : describe.skip)('practice log', () => {
  const practiceLog = require('../practiceLog');

  const at = (day, hour = 12, minute = 0) => new Date(2026, 10, day, hour, minute);
  const id = (literal) => literal.codePointAt(0);
  const answer = (format, wordId, correct, now, kanjiId = null) =>
    practiceLog.recordPracticeAnswer({ format, wordId, kanjiId, correct }, now);

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('spaces grammar by local day, caps at 30 days and resets on a tied miss and retry', async () => {
    const { getGrammarRetention } = require('../grammarRetention');
    const grade = (correct, now) => practiceLog.recordPracticeAnswer(
      { format: 'grammar', wordId: null, patternId: 'dake', correct }, now,
    );
    await answer('reading', 1, true, at(1));
    const expected = ['11-02', '11-05', '11-10', '11-18', '12-05', '12-06'];
    for (const [index, date] of expected.entries()) {
      const now = at(index + 1, 23, 59);
      await grade(true, at(index + 1, 0, 1));
      await grade(true, now);
      const history = await getGrammarRetention(now);
      expect(history.size).toBe(1);
      expect(history.get('dake')).toMatchObject({ days: index + 1, revisitDay: `2026-${date}` });
    }
    await grade(false, at(7));
    await grade(true, at(7));
    await grade(false, at(8));
    expect((await getGrammarRetention(at(7))).get('dake')).toMatchObject({ days: 1, revisitDay: '2026-11-08' });
  });

  it('keeps recurring grammar misses across merged patterns, corrections and a later relapse', async () => {
    const { getGrammarRetention } = require('../grammarRetention');
    const log = (patternId, correct, day) => practiceLog.recordPracticeAnswer(
      { format: 'grammar', wordId: null, patternId, correct }, at(day),
    );
    await log('doko-ka', false, 1);
    await log('qword-ka', false, 3);
    await log('qword-ka', true, 3);
    await log('qword-ka', true, 4);
    await log('qword-ka', false, 5);
    expect(await practiceLog.getGrammarMisses(at(3))).toEqual([]);
    expect(await practiceLog.getGrammarMisses(at(5))).toEqual(['qword-ka']);
    const history = await getGrammarRetention(at(4));
    expect(history.size).toBe(1);
    expect(history.get('qword-ka')).toMatchObject({ misses: 2, lastMissDay: '2026-11-03', days: 2 });
    expect((await getGrammarRetention(at(5))).get('qword-ka')).toMatchObject({
      misses: 3, lastMissDay: '2026-11-05', days: 0, lastCorrect: false,
    });
  });

  it('brings the words whose latest answer was a miss, per format, newest miss first', async () => {
    await answer('reading', 1, false, at(10));
    await answer('reading', 2, false, at(11));
    await answer('reading', 3, false, at(12));
    await answer('reading', 3, true, at(13)); // put right later: dropped
    await answer('listening', 1, true, at(12)); // another format: its own record
    await answer('reading', 4, false, new Date(2026, 9, 15)); // over 30 days before: forgotten
    const misses = await practiceLog.getPracticeMisses(at(20));
    expect(misses).toEqual({ reading: [2, 1], listening: [], cloze: [], compounds: [] });
    expect((await practiceLog.getPracticeMisses(new Date(2026, 11, 5))).reading).toEqual([2, 1]);
    expect((await practiceLog.getPracticeMisses(new Date(2026, 11, 25))).reading).toEqual([]);
  });

  it('counts the last 90 days by kind and, for grammar, by pattern', async () => {
    await answer('reading', 1, true, at(10));
    await answer('reading', 2, false, at(11));
    await answer('reading', 3, true, new Date(2026, 6, 1));
    await practiceLog.recordPracticeAnswer({ format: 'grammar', wordId: null, patternId: 'ga-subject', correct: false }, at(12));
    const counts = await practiceLog.getPracticeCounts(90, at(20));
    expect(counts.sort((a, b) => a.format.localeCompare(b.format))).toEqual([
      { format: 'grammar', patternId: 'ga-subject', total: 1, right: 0 },
      { format: 'reading', patternId: null, total: 2, right: 1 },
    ]);
  });

  it('keeps a compound missed while any of its kanji was last missed', async () => {
    await answer('compounds', 10, false, at(10, 9, 0), id('学'));
    await answer('compounds', 10, true, at(10, 9, 1), id('生'));
    await answer('compounds', 20, true, at(10, 9, 2), id('先'));
    expect((await practiceLog.getPracticeMisses(at(20))).compounds).toEqual([10]);
    await answer('compounds', 10, true, at(11), id('学'));
    expect((await practiceLog.getPracticeMisses(at(20))).compounds).toEqual([]);
  });

  it("counts today's answers by the local day, and moves no review, card or box", async () => {
    await answer('cloze', 1, true, at(10, 0, 30), id('水'));
    await answer('reading', 1, false, at(10, 23, 59));
    await answer('reading', 1, false, at(11, 0, 1));
    expect(await practiceLog.getPracticeAnswersToday(at(10, 18))).toBe(2);
    expect(await practiceLog.getPracticeAnswersToday(at(11))).toBe(1);
    const counts = await mockDb.getFirstAsync(
      `SELECT (SELECT COUNT(*) FROM review_log) AS reviews, (SELECT COUNT(*) FROM srs_cards) AS cards,
              (SELECT COUNT(*) FROM writing_progress) AS kanji`,
    );
    expect(counts).toEqual({ reviews: 0, cards: 0, kanji: 0 });
    expect((await practiceLog.getPracticeLog()).map((p) => [p.format, p.literal])).toEqual([
      ['cloze', '水'],
      ['reading', null],
      ['reading', null],
    ]);
  });

  it('needs a word or a kanji', async () => {
    await expect(answer('reading', null, true, at(10))).rejects.toThrow(/word or a kanji/);
  });

  it('a word answered in a song makes a study day, and is no miss of Practice (docs/songs.md 13.7)', async () => {
    const today = require('../today');
    await practiceLog.recordSongAnswer(7, false, at(10));
    await practiceLog.recordSongAnswer(8, true, at(10, 13));
    expect(await today.getStudyDays()).toEqual(['2026-11-10']);
    expect(await practiceLog.getPracticeAnswersToday(at(10, 18))).toBe(2);
    expect(await practiceLog.getPracticeMisses(at(11))).toEqual({ reading: [], listening: [], cloze: [], compounds: [] });
    expect((await practiceLog.getPracticeLog()).map((p) => [p.format, p.wordId, p.correct])).toEqual([
      ['song', 7, false],
      ['song', 8, true],
    ]);
  });

  describe('grammar answers (docs/grammar-drill.md)', () => {
    const grammar = (patternId, correct, now) => practiceLog.recordPracticeAnswer({ format: 'grammar', wordId: null, patternId, correct }, now);

    it('brings the patterns whose latest answer was a miss, newest first, and stays out of Practice misses', async () => {
      await grammar('ga-subject', false, at(10));
      await grammar('wo-object', false, at(11));
      await grammar('ni-time', false, at(12));
      await grammar('ni-time', true, at(13)); // put right later: dropped
      await grammar('de-place', true, at(12));
      await grammar('to-with', false, new Date(2026, 9, 15)); // over 30 days before: still in the notebook, still first
      await answer('reading', 1, false, at(12));
      expect(await practiceLog.getGrammarMisses(at(20))).toEqual(['wo-object', 'ga-subject', 'to-with']);
      expect(await practiceLog.getPracticeMisses(at(20))).toEqual({ reading: [1], listening: [], cloze: [], compounds: [] });
      // The same patterns as the mistake notebook's "Try again", however old the miss.
      const history = await require('../grammarRetention').getGrammarRetention(new Date(2026, 11, 25));
      const tryAgain = [...history].filter(([, record]) => !record.lastCorrect).map(([id]) => id);
      expect((await practiceLog.getGrammarMisses(new Date(2026, 11, 25))).sort()).toEqual(tryAgain.sort());
    });

    it("gives each pattern's latest answer, right or wrong, and none for a pattern never drilled", async () => {
      await grammar('ga-subject', false, at(10));
      await grammar('ga-subject', true, at(14));
      await grammar('wo-object', false, at(12));
      await answer('reading', 1, false, at(15));
      const last = await practiceLog.getGrammarLastPractised();
      expect([...last.entries()].sort()).toEqual([
        ['ga-subject', at(14).toISOString()],
        ['wo-object', at(12).toISOString()],
      ]);
    });

    it("counts for today's answers and the study days, and carries its pattern only on grammar rows", async () => {
      const today = require('../today');
      await grammar('ga-subject', true, at(10, 15));
      await answer('reading', 1, true, at(9));
      expect(await practiceLog.getPracticeAnswersToday(at(10, 18))).toBe(1);
      expect(await today.getStudyDays()).toEqual(['2026-11-10', '2026-11-09']);
      expect(await practiceLog.getPracticeLog()).toEqual([
        { format: 'reading', literal: null, wordId: 1, correct: true, answeredAt: at(9).toISOString() },
        { format: 'grammar', literal: null, wordId: null, patternId: 'ga-subject', correct: true, answeredAt: at(10, 15).toISOString() },
      ]);
    });

    it('needs a pattern on a grammar answer and none on the others, in the service and in the table', async () => {
      await expect(grammar(null, true, at(10))).rejects.toThrow(/names a pattern/);
      await expect(practiceLog.recordPracticeAnswer({ format: 'reading', wordId: 1, patternId: 'ga-subject', correct: true }, at(10))).rejects.toThrow(/names a pattern/);
      const insert = (format, wordId, patternId) =>
        mockDb.runAsync('INSERT INTO practice_log (format, word_id, pattern_id, correct, answered_at) VALUES (?, ?, ?, 1, ?)', format, wordId, patternId, 'x');
      await expect(insert('grammar', null, null)).rejects.toThrow(/CHECK/);
      await expect(insert('reading', 1, 'ga-subject')).rejects.toThrow(/CHECK/);
      await expect(insert('verbs', null, 'ga-subject')).rejects.toThrow(/CHECK/);
      await insert('grammar', null, 'ga-subject');
    });
  });

  describe('an answer as Practice and the PC drills save it (savePracticeAnswer)', () => {
    const practice = require('../practice');
    const writing = require('../writing');
    const today = require('../today');
    const drills = require('../drills');
    const word = (id) => ({ id, word: '学生', reading: 'がくせい' });
    const kanji = (literal, leitnerBox) => ({ id: id(literal), literal, leitnerBox });
    const box = async (literal) =>
      (await mockDb.getFirstAsync('SELECT box FROM writing_progress WHERE kanji_id = ?', id(literal)))?.box ?? null;

    it('logs a reading answer, and the day counts as a study day', async () => {
      const now = at(10, 15);
      expect(await practice.savePracticeAnswer({ format: 'reading', item: { word: word(1) } }, { correct: false }, {}, now)).toEqual({
        reset: false,
      });
      expect((await practiceLog.getPracticeLog()).map((p) => [p.format, p.wordId, p.correct])).toEqual([['reading', 1, false]]);
      expect(await today.getStudyDays()).toEqual(['2026-11-10']);
      expect((await practiceLog.getPracticeMisses(now)).reading).toEqual([1]);
    });

    it('logs the hidden kanji of a gap', async () => {
      await practice.savePracticeAnswer({ format: 'cloze', item: { word: word(1), target: kanji('学', null) } }, { correct: true }, {}, at(10));
      expect((await practiceLog.getPracticeLog()).map((p) => [p.format, p.literal, p.correct])).toEqual([['cloze', '学', true]]);
    });

    it('sets a missed compound kanji to Starting, and leaves it when right or already there', async () => {
      await writing.setLeitnerStatus(id('学'), 3);
      await writing.setLeitnerStatus(id('生'), 1);
      const item = { format: 'compounds', item: { word: word(1), kanji: [kanji('学', 3), kanji('生', 1)] } };
      expect(await practice.savePracticeAnswer(item, { correct: true, kanjiId: id('学') }, {}, at(10))).toEqual({ reset: false });
      expect(await box('学')).toBe(3);
      expect(await practice.savePracticeAnswer(item, { correct: false, kanjiId: id('生') }, {}, at(10))).toEqual({ reset: false });
      expect(await practice.savePracticeAnswer(item, { correct: false, kanjiId: id('学') }, {}, at(10))).toEqual({ reset: true });
      expect(await box('学')).toBe(1);
      expect((await practiceLog.getPracticeLog()).map((p) => [p.literal, p.correct])).toEqual([
        ['学', true],
        ['生', false],
        ['学', false],
      ]);
      // A box change is not a review.
      expect((await mockDb.getFirstAsync('SELECT COUNT(*) AS n FROM review_log')).n).toBe(0);
    });

    it("asks a drill round from the learner's practice source, the latest misses first (getDrillRequest)", async () => {
      await answer('listening', 7, false, at(10));
      await answer('listening', 8, false, at(11));
      expect(await practice.getDrillRequest('listening', 10, at(12))).toEqual({ count: 10, source: { kind: 'started' }, prefer: [8, 7] });
      await drills.updateDrillSettings({ source: { kind: 'mine' } });
      expect(await practice.getDrillRequest('reading', 5, at(12))).toEqual({ count: 5, source: { kind: 'mine' }, prefer: [] });
    });
  });
});

describe('migration 23 -> 24: practice_log takes grammar answers', () => {
  it('keeps every existing row, id and index, and adds the pattern column and index', () => {
    const { DatabaseSync } = require('node:sqlite');
    const { USER_MIGRATIONS } = require('../userSchema');
    const db = new DatabaseSync(':memory:');
    for (const sql of USER_MIGRATIONS.slice(0, 23)) db.exec(sql);
    const insert = db.prepare('INSERT INTO practice_log (id, format, word_id, kanji_id, correct, answered_at) VALUES (?, ?, ?, ?, ?, ?)');
    const rows = [
      [3, 'reading', 100, null, 0, '2026-11-20T09:00:00.000Z'],
      [7, 'compounds', 200, 0x5b66, 1, '2026-11-21T09:00:00.000Z'],
      [9, 'cloze', null, 0x6c34, 1, '2026-11-22T09:00:00.000Z'],
    ];
    for (const r of rows) insert.run(...r);
    const read = () =>
      db.prepare('SELECT id, format, word_id, kanji_id, correct, answered_at FROM practice_log ORDER BY id').all().map((r) => Object.values(r));

    db.exec(USER_MIGRATIONS[23]);

    expect(read()).toEqual(rows);
    expect(db.prepare('SELECT COUNT(*) AS n FROM practice_log WHERE pattern_id IS NOT NULL').get().n).toBe(0);
    const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'practice_log' ORDER BY name").all();
    expect(indexes.map((i) => i.name)).toEqual(['idx_practice_log_pattern', 'idx_practice_log_time', 'idx_practice_log_word']);
    // New rows continue after the kept ids.
    db.prepare("INSERT INTO practice_log (format, pattern_id, correct, answered_at) VALUES ('grammar', 'ga-subject', 1, 'x')").run();
    expect(db.prepare("SELECT id FROM practice_log WHERE format = 'grammar'").get().id).toBe(10);
    expect(() => db.prepare("INSERT INTO practice_log (format, correct, answered_at) VALUES ('grammar', 1, 'x')").run()).toThrow(/CHECK/);
  });
});

describe('migration 24 -> 25: practice_log takes song answers', () => {
  it('keeps every row, its id, its pattern and the indexes', () => {
    const { DatabaseSync } = require('node:sqlite');
    const { USER_MIGRATIONS } = require('../userSchema');
    const db = new DatabaseSync(':memory:');
    for (const sql of USER_MIGRATIONS.slice(0, 24)) db.exec(sql);
    const insert = db.prepare('INSERT INTO practice_log (id, format, word_id, kanji_id, pattern_id, correct, answered_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    const rows = [
      [3, 'reading', 100, null, null, 0, '2026-11-20T09:00:00.000Z'],
      [8, 'grammar', null, null, 'ga-subject', 1, '2026-11-21T09:00:00.000Z'],
    ];
    for (const r of rows) insert.run(...r);
    expect(() => insert.run(9, 'song', 100, null, null, 1, 'x')).toThrow(/CHECK/);

    db.exec(USER_MIGRATIONS[24]);

    const read = db.prepare('SELECT id, format, word_id, kanji_id, pattern_id, correct, answered_at FROM practice_log ORDER BY id').all();
    expect(read.map((r) => Object.values(r))).toEqual(rows);
    const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'practice_log' ORDER BY name").all();
    expect(indexes.map((i) => i.name)).toEqual(['idx_practice_log_pattern', 'idx_practice_log_time', 'idx_practice_log_word']);
    db.prepare("INSERT INTO practice_log (format, word_id, correct, answered_at) VALUES ('song', 100, 1, 'x')").run();
    expect(db.prepare("SELECT id FROM practice_log WHERE format = 'song'").get().id).toBe(9);
  });
});
