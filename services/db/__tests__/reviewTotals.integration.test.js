/**
 * Today and the Review tab say the same numbers (`reviewTotals`): with work waiting, with daily limits that hold some
 * back, and once nothing is new. Against the built dict.db.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

(hasDictionary ? describe : describe.skip)('the review totals on Today and Review', () => {
  const queries = require('../queries');
  const writing = require('../writing');
  const flashcards = require('../flashcards');
  const today = require('../today');
  const reviewQueues = require('../reviewQueues');
  const { reviewTotals } = require('../../../utils/today');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  async function both() {
    const now = new Date();
    const plan = await today.getTodayPlan(now);
    const queues = await reviewQueues.getReviewQueues(await queries.getCustomLists(), now);
    const count = (q) => ({ due: q.due.length, fresh: q.fresh.length });
    return {
      plan,
      today: reviewTotals(plan.writing, plan.flashcards, plan.myWords),
      review: reviewTotals(count(queues.queue), count(queues.cards), count(queues.myWords)),
    };
  }

  it('agree for a new learner, with limits, and with nothing new a day', async () => {
    let totals = await both();
    expect(totals.today).toEqual(totals.review);
    expect(totals.today.minutes).toBe(totals.plan.minutes);

    await writing.updateWritingSettings({ dailyNewLimit: 3 });
    await flashcards.updateFlashcardSettings({ newPerDay: 2, myWordsNewPerDay: 1 });
    const list = await queries.createCustomList('Später');
    for (const literal of '曜駅電車寺') await queries.setKanjiInList(list, literal.codePointAt(0), true);
    totals = await both();
    expect(totals.today).toEqual(totals.review);
    expect(totals.today.writing).toBe(3);

    await writing.updateWritingSettings({ dailyNewLimit: 0 });
    await flashcards.updateFlashcardSettings({ newPerDay: 0, myWordsNewPerDay: 0 });
    totals = await both();
    expect(totals.today).toEqual(totals.review);
    expect(totals.today).toMatchObject({ left: 0, minutes: 0 });
  });
});
