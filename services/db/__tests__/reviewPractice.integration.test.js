/**
 * What the Review tab may promise when a queue has nothing left: the practice counts are what the practice queues
 * serve, "Done" needs a review today, and the kanji of the day's default source is never stored as a choice.
 * Against the built dict.db.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

(hasDictionary ? describe : describe.skip)('Review practice counts and the daily source', () => {
  const queries = require('../queries');
  const writing = require('../writing');
  const flashcards = require('../flashcards');
  const settings = require('../settings');
  const reviewQueues = require('../reviewQueues');
  const kanjiId = (literal) => literal.codePointAt(0);
  const daysAgo = (n) => new Date(Date.now() - n * 86_400_000);
  const storedUi = async () => {
    const row = await mockDb.getFirstAsync("SELECT value FROM settings WHERE key = 'ui'");
    return row ? JSON.parse(row.value) : null;
  };

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('has nothing to practise and nothing done for a new learner', async () => {
    expect(await reviewQueues.getReviewPractice({ kind: 'all' })).toEqual({
      done: { writing: 0, cards: 0, myWords: 0 },
      available: { writing: 0, cards: 0, myWords: 0 },
    });
    const empty = await queries.createCustomList('Empty');
    expect(await writing.countWritingPractice({ kind: 'list', listId: empty })).toBe(0);
  });

  it('counts what the practice queues serve', async () => {
    for (const literal of '一二三') {
      await writing.recordWritingReview(kanjiId(literal), true, { now: daysAgo(1).toISOString() });
    }
    await flashcards.recordFlashcardReview('kanji', kanjiId('一'), 'easy', { now: daysAgo(1) });
    const now = new Date();
    const later = new Date(now.getTime());
    const { available, done } = await reviewQueues.getReviewPractice({ kind: 'all' }, later);
    expect(done).toEqual({ writing: 0, cards: 0, myWords: 0 });
    expect(available.writing).toBe((await writing.getWritingPracticeQueue({ kind: 'all' }, [], 200)).length);
    expect(available.cards).toBe((await flashcards.getFlashcardPracticeQueue([], 200, later, 'main')).length);
    expect(available.myWords).toBe((await flashcards.getFlashcardPracticeQueue([], 200, later, 'mine')).length);
    expect(available.cards).toBeGreaterThan(0);

    // A list is practised whole, its new kanji too; what was practised this session is left out.
    const list = await queries.createCustomList('Later');
    for (const literal of '曜駅') await queries.setKanjiInList(list, kanjiId(literal), true);
    const source = { kind: 'list', listId: list };
    expect(await writing.countWritingPractice(source)).toBe(2);
    expect(await writing.countWritingPractice(source, [kanjiId('曜')])).toBe(1);
  });

  it('counts only graded reviews of today as done, by queue', async () => {
    await writing.recordWritingReview(kanjiId('一'), true);
    await writing.recordWritingReview(kanjiId('二'), true, { practice: true });
    await flashcards.recordFlashcardReview('kanji', kanjiId('三'), 'good');
    expect((await reviewQueues.getReviewPractice({ kind: 'all' })).done).toEqual({ writing: 1, cards: 1, myWords: 0 });
  });

  it('starts the kanji of the day at N5 without storing that as a choice', async () => {
    expect((await settings.getUiSettings()).kanjiOfTheDaySource).toEqual({ kind: 'jlpt', level: 5 });
    await settings.updateUiSettings({ practiceCount: 10 });
    expect(await storedUi()).not.toHaveProperty('kanjiOfTheDaySource');
    expect((await settings.getUiSettings()).kanjiOfTheDaySource).toEqual({ kind: 'jlpt', level: 5 });
  });

  it('keeps a stored source, "all" included, and drops a malformed one', async () => {
    await settings.updateUiSettings({ kanjiOfTheDaySource: { kind: 'all' } });
    await settings.updateUiSettings({ politeVerbs: false });
    expect((await storedUi()).kanjiOfTheDaySource).toEqual({ kind: 'all' });
    expect((await settings.getUiSettings()).kanjiOfTheDaySource).toEqual({ kind: 'all' });

    await settings.writeSettingObject('ui', { kanjiOfTheDaySource: { kind: 'jlpt', level: 9 } });
    expect((await settings.getUiSettings()).kanjiOfTheDaySource).toEqual({ kind: 'jlpt', level: 5 });
    // The writing review's own default is separate.
    expect((await writing.getWritingSettings()).source).toEqual({ kind: 'all' });
  });
});
