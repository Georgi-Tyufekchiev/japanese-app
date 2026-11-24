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
