/**
 * Lists first (the `flashcards` setting `priorityLists`): the kanji and words of the learner's lists come first in
 * the writing, Kanji and Words queues (due, then new) and in the review's Practice more; with no list picked the
 * queues keep their usual order. Against the built dict.db; skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('lists first', () => {
  const queries = require('../queries');
  // The Words tab's search (one spelling per entry), as the phone and Onigi Reader search.
  const searchWords = (text) =>
    require('../words').searchWordsInGroup(text, require('../../../types/words').NO_WORD_FILTERS, 50);
  const myWords = require('../myWords');
  const flashcards = require('../flashcards');
  const writing = require('../writing');
  const at = (day, hour = 12) => new Date(2026, 9, day, hour);
  const find = async (word) => (await searchWords(word)).find((w) => w.word === word);
  const kanjiId = (literal) => literal.codePointAt(0);
  const settings = async (changes = {}) => ({ ...(await flashcards.getFlashcardSettings()), ...changes });

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('gives the Words queue the lists’ new words first, only the picked lists, none when none is picked', async () => {
    const ids = [];
    for (const word of ['学校', '先生', '学生']) ids.push((await find(word)).id);
    await myWords.addMyWords(ids.slice(0, 2));
    const lesson = await queries.createCustomList('Lesson 3');
    await queries.setWordInList(lesson, ids[2], true);
    const fresh = async (changes) =>
      (await flashcards.getFlashcardQueue(await settings({ myWordsNewPerDay: 10, ...changes }), at(1), 'mine')).fresh.map(
        (c) => c.refId,
      );
    const usual = await fresh({ priorityLists: [] });
    expect([...usual].sort()).toEqual([...ids].sort());
    const first = [ids[2], ...usual.filter((id) => id !== ids[2])];
    expect(await fresh({})).toEqual(first);
    expect(await fresh({ priorityLists: ['lesson 3'] })).toEqual(first);
    expect(await fresh({ priorityLists: ['Other'] })).toEqual(usual);
  });

  it('puts the lists’ kanji first among new writing kanji and new kanji cards', async () => {
    const list = await queries.createCustomList('Kanji to learn');
    await queries.setKanjiInList(list, kanjiId('曜'), true);
    const firstNew = (await writing.getNewKanji({ kind: 'all' }, 1))[0];
    expect(firstNew.literal).toBe('曜');

    for (const [i, literal] of ['一', '二', '曜'].entries()) {
      await writing.recordWritingReview(kanjiId(literal), true, { now: at(1, 9 + i).toISOString() });
    }
    const queue = await flashcards.getFlashcardQueue(await settings({ newPerDay: 10 }), at(2), 'main');
    expect(queue.fresh.map((c) => c.label)).toEqual(['曜', '一', '二']);
    await flashcards.updateFlashcardSettings({ priorityLists: [] });
    const usual = await flashcards.getFlashcardQueue(await settings({ newPerDay: 10 }), at(2), 'main');
    expect(usual.fresh.map((c) => c.label)).toEqual(['一', '二', '曜']);
  });

  it('reviews the lists’ due cards first, then the weakest, and practises them first too', async () => {
    const list = await queries.createCustomList('Kanji to learn');
    await queries.setKanjiInList(list, kanjiId('三'), true);
    for (const [i, literal] of ['一', '二', '三'].entries()) {
      await writing.recordWritingReview(kanjiId(literal), true, { now: at(1, 9 + i).toISOString() });
      await flashcards.recordFlashcardReview('kanji', kanjiId(literal), literal === '三' ? 'easy' : 'good', { now: at(2, 9 + i) });
    }
    // Months later all three are due; 三 (the list's, though the strongest) leads.
    const due = await flashcards.getFlashcardQueue(await settings(), new Date(2027, 2, 1), 'main');
    expect(due.due.map((c) => c.label)[0]).toBe('三');
    const writingDue = await writing.getWritingQueue({ kind: 'all' }, 0, new Date(2027, 2, 1).toISOString());
    expect(writingDue.due.map((k) => k.literal)[0]).toBe('三');

    // Practice more (nothing due): the list's first, then the weakest.
    const practice = await flashcards.getFlashcardPracticeQueue([], 3, at(3), 'main', { weakest: true, listsFirst: 'all' });
    expect(practice.map((c) => c.label)[0]).toBe('三');
    const plain = await flashcards.getFlashcardPracticeQueue([], 3, at(3), 'main', { weakest: true, listsFirst: [] });
    expect(plain.map((c) => c.label)).toHaveLength(3);
    expect(plain.map((c) => c.label)[2]).toBe('三');
  });
});
