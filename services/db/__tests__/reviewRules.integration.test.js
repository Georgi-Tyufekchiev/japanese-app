/**
 * The review's rules where its queues meet (docs/rules.md 5-7): siblings held back in Practice more and the slipping
 * cards, the slipping count matching what is served, a kanji put in a box by hand counted as a review (never new), a
 * card rated Again today counted once against the review limit, the limit choosing the weakest before the lists lead,
 * Practice more taking the lists first by itself, and the writing rebuild starting after a Back to New. Against the
 * built dict.db; skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('review rules', () => {
  const queries = require('../queries');
  // The Words tab's search (one spelling per entry), as the phone and Onigi Reader search.
  const searchWords = (text) =>
    require('../words').searchWordsInGroup(text, require('../../../types/words').NO_WORD_FILTERS, 50);
  const myWords = require('../myWords');
  const flashcards = require('../flashcards');
  const writing = require('../writing');
  const reviewQueues = require('../reviewQueues');
  const today = require('../today');
  const at = (day, hour = 12) => new Date(2026, 9, day, hour);
  /** Local noon `n` days from the real today (a box set by hand is stamped with the real clock). */
  const fromToday = (n, hour = 12) => {
    const d = new Date();
    d.setHours(hour, 0, 0, 0);
    d.setDate(d.getDate() + n);
    return d;
  };
  const kanjiId = (literal) => literal.codePointAt(0);
  const find = async (word) => (await searchWords(word)).find((w) => w.word === word);
  const labels = (cards) => cards.map((c) => c.label);

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('never practises a kanji card on a day its writing was reviewed, nor a word asked English -> Japanese that day', async () => {
    await writing.recordWritingReview(kanjiId('一'), true, { now: at(1).toISOString() });
    await flashcards.recordFlashcardReview('kanji', kanjiId('一'), 'good', { now: at(2) });
    expect(labels(await flashcards.getFlashcardPracticeQueue([], 20, at(3)))).toEqual(['一']);
    await writing.recordWritingReview(kanjiId('一'), true, { now: at(3, 9).toISOString() });
    expect(await flashcards.getFlashcardPracticeQueue([], 20, at(3))).toEqual([]);
    expect(await flashcards.getFlashcardPracticeQueue([], 20, at(3), 'main', { scope: { kind: 'started' } })).toEqual([]);
    expect(labels(await flashcards.getFlashcardPracticeQueue([], 20, at(4)))).toEqual(['一']);

    const school = await find('学校');
    await myWords.addMyWords([school.id], at(1));
    await flashcards.recordFlashcardReview('word', school.id, 'good', { now: at(2) });
    expect(labels(await flashcards.getFlashcardPracticeQueue([], 20, at(3), 'mine'))).toEqual(['学校']);
    await flashcards.recordFlashcardReview('word', school.id, 'good', { now: at(3, 9), produce: true });
    expect(await flashcards.getFlashcardPracticeQueue([], 20, at(3), 'mine')).toEqual([]);
  });

  it('serves and counts the same slipping cards: no sibling held back, none rated today, none past the review limit', async () => {
    for (const [i, literal] of ['一', '二', '三'].entries()) {
      await flashcards.recordFlashcardReview('kanji', kanjiId(literal), 'good', { now: at(1, 9 + i) });
    }
    await mockDb.runAsync("UPDATE srs_cards SET lapses = 6 WHERE kind = 'kanji'");
    const late = at(60);
    expect(labels(await flashcards.getSlippingCards(late)).sort()).toEqual(['一', '三', '二'].sort());
    expect(await flashcards.countSlippingCards(late)).toBe(3);

    // 一 written today waits for tomorrow; 二 rated today (and no longer due) has nothing left to practise.
    await writing.recordWritingReview(kanjiId('一'), true, { now: at(60, 9).toISOString() });
    await flashcards.recordFlashcardReview('kanji', kanjiId('二'), 'good', { now: at(60, 10) });
    expect(labels(await flashcards.getSlippingCards(late))).toEqual(['三']);
    expect(await flashcards.countSlippingCards(late)).toBe(1);

    // The review limit is used up by 二: 三, due, waits as it does in the Kanji queue.
    await flashcards.updateFlashcardSettings({ maxReviewsPerDay: 1 });
    expect((await flashcards.getFlashcardQueue(await flashcards.getFlashcardSettings(), late, 'main')).due).toEqual([]);
    expect(await flashcards.getSlippingCards(late)).toEqual([]);
    expect(await flashcards.countSlippingCards(late)).toBe(0);
  });

  it('counts a kanji put in a box by hand as a review from its first one, never as a new kanji', async () => {
    await writing.recordWritingReview(kanjiId('山'), true, { now: fromToday(-10).toISOString() });
    await writing.setLeitnerStatus(kanjiId('川'), 1);
    await writing.recordWritingReview(kanjiId('川'), true, { now: fromToday(1, 9).toISOString() });
    const now = fromToday(1).toISOString();

    const queue = await writing.getWritingQueue({ kind: 'all' }, 5, now);
    expect(queue.newToday).toBe(0);
    expect(queue.due.map((k) => k.literal)).toEqual(['山']);

    // With a limit of one review a day, 川's review used it: 山 waits.
    await writing.updateWritingSettings({ maxReviewsPerDay: 1 });
    const limited = await writing.getWritingQueue({ kind: 'all' }, 5, now);
    expect(limited.due).toEqual([]);
    expect(limited.waiting).toBe(1);

    // A kanji started by its review is new that day, as before.
    await writing.recordWritingReview(kanjiId('木'), true, { now: fromToday(1, 10).toISOString() });
    expect((await writing.getWritingQueue({ kind: 'all' }, 5, now)).newToday).toBe(1);
  });

  it('counts a card rated Again today once against the shared review limit', async () => {
    const school = await find('学校');
    await myWords.addMyWords([school.id], at(1));
    await flashcards.recordFlashcardReview('kanji', kanjiId('一'), 'good', { now: at(1) });
    await flashcards.recordFlashcardReview('word', school.id, 'good', { now: at(1) });
    await flashcards.recordFlashcardReview('kanji', kanjiId('一'), 'again', { now: at(60, 9) });
    const settings = { ...(await flashcards.getFlashcardSettings()), maxReviewsPerDay: 2 };

    // 一 is due again today but counted among today's one review: the Words queue keeps the other slot.
    const main = await flashcards.getFlashcardQueue(settings, at(60), 'main');
    expect(labels(main.due)).toEqual(['一']);
    const mine = await flashcards.getFlashcardQueue(settings, at(60), 'mine');
    expect(labels(mine.due)).toEqual(['学校']);
    expect(mine.waiting).toBe(0);
  });

  it('lets a review limit take the weakest, then puts the lists first among them', async () => {
    const list = await queries.createCustomList('Kanji to learn');
    for (const literal of ['一', '三']) await queries.setKanjiInList(list, kanjiId(literal), true);
    const ratings = { 一: 'good', 二: 'hard', 三: 'easy' };
    for (const [i, literal] of ['一', '二', '三'].entries()) {
      await flashcards.recordFlashcardReview('kanji', kanjiId(literal), ratings[literal], { now: at(2, 9 + i) });
    }
    const later = new Date(2027, 2, 1);
    const settings = await flashcards.getFlashcardSettings();
    expect(labels((await flashcards.getFlashcardQueue(settings, later, 'main')).due)).toEqual(['一', '三', '二']);
    const limited = await flashcards.getFlashcardQueue({ ...settings, maxReviewsPerDay: 2 }, later, 'main');
    expect(labels(limited.due)).toEqual(['一', '二']);
    expect(limited.waiting).toBe(1);

    // Writing the same way: 三 written twice is the strongest, 二 with a hint the weakest.
    await writing.recordWritingReview(kanjiId('三'), true, { now: at(1, 9).toISOString() });
    await writing.recordWritingReview(kanjiId('一'), true, { now: at(1, 10).toISOString() });
    await writing.recordWritingReview(kanjiId('二'), true, { now: at(1, 11).toISOString(), hintUsed: true });
    await writing.recordWritingReview(kanjiId('三'), true, { now: at(8).toISOString() });
    const literals = (queue) => queue.due.map((k) => k.literal);
    expect(literals(await writing.getWritingQueue({ kind: 'all' }, 0, later.toISOString()))).toEqual(['一', '三', '二']);
    await writing.updateWritingSettings({ maxReviewsPerDay: 2 });
    expect(literals(await writing.getWritingQueue({ kind: 'all' }, 0, later.toISOString()))).toEqual(['一', '二']);
  });

  it('takes the lists first, then the weakest, in the review’s Practice more without being told; a scope keeps its order', async () => {
    const list = await queries.createCustomList('Kanji to learn');
    await queries.setKanjiInList(list, kanjiId('三'), true);
    for (const [i, literal] of ['一', '二', '三'].entries()) {
      await flashcards.recordFlashcardReview('kanji', kanjiId(literal), literal === '三' ? 'easy' : 'good', { now: at(2, 9 + i) });
    }
    expect(labels(await flashcards.getFlashcardPracticeQueue([], 3, at(3)))[0]).toBe('三');
    await flashcards.updateFlashcardSettings({ priorityLists: [] });
    expect(labels(await flashcards.getFlashcardPracticeQueue([], 3, at(3)))[2]).toBe('三');
    // The Practice sheet's source: soonest due first, no list ahead.
    await flashcards.updateFlashcardSettings({ priorityLists: 'all' });
    const scoped = await flashcards.getFlashcardPracticeQueue([], 3, at(3), 'main', { scope: { kind: 'started' } });
    const soonest = await mockDb.getAllAsync("SELECT ref_id FROM srs_cards WHERE kind = 'kanji' ORDER BY due_date, id");
    expect(scoped.map((c) => c.refId)).toEqual(soonest.map((r) => r.ref_id));
  });

  describe('a pile of forgotten kanji', () => {
    const all = { kind: 'all' };
    const literals = (queue) => queue.due.map((k) => k.literal);
    const queueOn = (day, newLimit = 5) => writing.getWritingQueue(all, newLimit, at(day, 18).toISOString());
    const review = (literal, passed, day, options) =>
      writing.recordWritingReview(kanjiId(literal), passed, { now: at(day).toISOString(), ...options });

    /** `count` N5 kanji passed on day 1, so all late by day 30, from the weakest memory to the strongest. */
    async function seedLate(count) {
      const rows = await mockDb.getAllAsync('SELECT literal FROM kanji WHERE jlpt = 5 ORDER BY id LIMIT ?', count);
      for (const [i, { literal }] of rows.entries()) {
        await review(literal, true, 1);
        await mockDb.runAsync('UPDATE writing_progress SET stability = ? WHERE kanji_id = ?', 2 + i, kanjiId(literal));
      }
      return rows.map((row) => row.literal);
    }

    it('serves the strongest few, holds new kanji back and counts down with each forgotten one', async () => {
      const strongest = (await seedLate(40)).reverse();
      let queue = await queueOn(30);
      expect(literals(queue)).toEqual(strongest.slice(0, 8));
      expect(queue).toMatchObject({ fresh: [], waiting: 32, forgetsLeft: 8 });

      // A pass, a practice miss and a new kanji's miss use none of the eight.
      await review(strongest[0], true, 30);
      await review(strongest[39], false, 30, { practice: true });
      await review('雨', false, 30);
      queue = await queueOn(30);
      expect(queue.forgetsLeft).toBe(8);
      expect(literals(queue)).toEqual(strongest.slice(1, 9));

      for (const literal of strongest.slice(1, 4)) await review(literal, false, 30);
      queue = await queueOn(30);
      expect(queue.forgetsLeft).toBe(5);
      expect(literals(queue)).toEqual(strongest.slice(4, 9));

      for (const literal of strongest.slice(4, 9)) await review(literal, false, 30);
      queue = await queueOn(30);
      // 39 was practised (missed), so it is due tomorrow: 40 less the one passed, the eight failed and that one.
      expect(queue).toMatchObject({ due: [], fresh: [], forgetsLeft: 0, waiting: 30 });

      // The next day the forgotten ones come back first, then the pile moves on.
      queue = await queueOn(31);
      const missed = strongest.slice(1, 9);
      // 雨 and the practised one are due today too.
      const today = [...missed, '雨', strongest[39]].sort();
      expect(literals(queue).slice(0, 10).sort()).toEqual(today);
      expect(literals(queue).slice(10)).toEqual(strongest.slice(9, 17));
      expect(queue.forgetsLeft).toBe(8);
    });

    it('serves all of them as before with no limit, and lets new kanji follow its own rule', async () => {
      const weakest = await seedLate(40);
      await writing.updateWritingSettings({ relearnPerDay: 0 });
      const queue = await queueOn(30);
      expect(literals(queue)).toEqual(weakest);
      expect(queue).toMatchObject({ waiting: 0, forgetsLeft: null });
      expect(queue.fresh).toHaveLength(5);
    });

    it('is no pile while the late ones fit the day: weakest first, new kanji as usual', async () => {
      const weakest = await seedLate(5);
      const queue = await queueOn(30);
      expect(literals(queue)).toEqual(weakest);
      expect(queue).toMatchObject({ waiting: 0, forgetsLeft: 8 });
      expect(queue.fresh).toHaveLength(5);
    });

    it('keeps a pile within the review limit, and lets new kanji in when fewer under a backlog is off', async () => {
      const strongest = (await seedLate(40)).reverse();
      await writing.updateWritingSettings({ maxReviewsPerDay: 3, newWhenBacklog: false });
      const queue = await queueOn(30);
      expect(literals(queue)).toEqual(strongest.slice(0, 3));
      expect(queue.waiting).toBe(37);
      expect(queue.fresh).toHaveLength(5);
    });

    it('counts only what a session would serve beside the chosen source and on Today', async () => {
      const strongest = (await seedLate(40)).reverse();
      const list = await queries.createCustomList('Weakest');
      await queries.setKanjiInList(list, kanjiId(strongest[39]), true);
      await writing.updateWritingSettings({ source: { kind: 'list', list: 'Weakest' } });
      const lists = [{ id: list, name: 'Weakest' }];
      const queues = await reviewQueues.getReviewWritingQueues(await writing.getWritingSettings(), lists, at(30));
      expect(literals(queues.queue)).toEqual([strongest[39]]);
      expect(queues).toMatchObject({ dueOutside: 8, allDue: 8 });
      expect((await today.getTodayPlan(at(30))).writing.due).toBe(1);
    });
  });

  it('holds a kanji’s writing back on a day its flashcard was rated, without counting it as waiting', async () => {
    for (const literal of ['一', '二']) await writing.recordWritingReview(kanjiId(literal), true, { now: at(1).toISOString() });
    const list = await queries.createCustomList('Two');
    for (const literal of ['一', '二']) await queries.setKanjiInList(list, kanjiId(literal), true);
    const literals = async (day, source = { kind: 'all' }) => {
      const queue = await writing.getWritingQueue(source, 0, at(day, 18).toISOString());
      expect(queue.waiting).toBe(0);
      return queue.due.map((k) => k.literal).sort();
    };
    expect(await literals(30)).toEqual(['一', '二'].sort());
    await flashcards.recordFlashcardReview('kanji', kanjiId('一'), 'good', { now: at(30, 9) });
    expect(await literals(30)).toEqual(['二']);
    expect(await literals(30, { kind: 'list', listId: list })).toEqual(['二']);
    expect((await today.getTodayPlan(at(30, 18))).writing.due).toBe(1);
    // A practice rating holds it too.
    await flashcards.recordFlashcardPractice('kanji', kanjiId('二'), true, at(30, 10));
    expect(await literals(30)).toEqual([]);
    expect(await literals(31)).toEqual(['一', '二'].sort());

    // With one relearning a day, the held kanji is out of the pile and the other takes its place.
    await writing.updateWritingSettings({ relearnPerDay: 1 });
    await flashcards.recordFlashcardReview('kanji', kanjiId('一'), 'good', { now: at(40, 9) });
    expect((await writing.getWritingQueue({ kind: 'all' }, 0, at(40).toISOString())).due.map((k) => k.literal)).toEqual(['二']);
  });

  it('leaves a kanji written today out of writing practice, and takes it last in a list', async () => {
    for (const literal of ['一', '二']) await writing.recordWritingReview(kanjiId(literal), true, { now: at(1).toISOString() });
    const list = await queries.createCustomList('Two');
    for (const literal of ['一', '二']) await queries.setKanjiInList(list, kanjiId(literal), true);
    await writing.recordWritingPractice(kanjiId('一'), true, at(2, 9).toISOString());
    const practice = async (source) => (await writing.getWritingPracticeQueue(source, [], 20, at(2, 18).toISOString())).map((k) => k.literal);
    expect(await practice({ kind: 'all' })).toEqual(['二']);
    expect(await writing.countWritingPractice({ kind: 'all' }, [], at(2, 18).toISOString())).toBe(1);
    expect(await practice({ kind: 'list', listId: list })).toEqual(['二', '一']);
    expect(await writing.countWritingPractice({ kind: 'list', listId: list }, [], at(2, 18).toISOString())).toBe(2);
  });

  it('takes a word marked known out of the due queues and counts, and brings it back as it was', async () => {
    const wordStates = require('../wordStates');
    const stats = require('../stats');
    const school = await find('学校');
    await myWords.addMyWords([school.id], at(1));
    await flashcards.recordFlashcardReview('word', school.id, 'good', { now: at(1) });
    await flashcards.recordFlashcardReview('word', school.id, 'good', { now: at(1), produce: true });
    await mockDb.runAsync('UPDATE srs_cards SET lapses = 6');
    const later = at(60);
    const settings = await flashcards.getFlashcardSettings();
    const cards = () => mockDb.getAllAsync('SELECT * FROM srs_cards ORDER BY id');
    const before = await cards();
    const seen = async () => ({
      queue: (await flashcards.getFlashcardQueue(settings, later, 'mine')).due.length,
      due: await flashcards.getFlashcardDueCount(later),
      now: await stats.countDueNow(later),
      slipping: await flashcards.countSlippingCards(later),
      forecast: (await flashcards.getFlashcardForecast(7, at(1))).reduce((n, d) => n + d.count, 0),
      statsForecast: (await stats.getCardForecast(30, at(1))).reduce((n, d) => n + d.count, 0),
    });
    const all = await seen();
    expect(Object.values(all).every((n) => n > 0)).toBe(true);
    const mark = await wordStates.markWordKnown(school.id, at(59));
    expect(Object.values(await seen())).toEqual([0, 0, 0, 0, 0, 0]);
    // Practice neither gets a due card it would not have had.
    expect(await flashcards.getProductionPracticeQueue([], 20, later)).toEqual([]);
    expect((await flashcards.getMixedFlashcards({ kanji: 0, verbs: 0, adjectives: 0, verbListId: null, adjectiveListId: null, extraLists: [] }, later)).verbs).toEqual([]);
    await wordStates.restoreWordMark(school.id, mark, at(59));
    expect(await seen()).toEqual(all);
    await wordStates.setWordKnown(school.id, true, at(59));
    await wordStates.setWordKnown(school.id, false, at(59, 13));
    expect(await seen()).toEqual(all);
    expect(await cards()).toEqual(before);
  });

  it('counts each card once among today’s reviews, however often it was rated Again', async () => {
    await flashcards.recordFlashcardReview('kanji', kanjiId('一'), 'again', { now: at(2, 9) });
    await flashcards.recordFlashcardReview('kanji', kanjiId('一'), 'good', { now: at(2, 10) });
    await flashcards.recordFlashcardPractice('kanji', kanjiId('一'), false, at(2, 11));
    await flashcards.recordFlashcardPractice('kanji', kanjiId('一'), true, at(2, 11));
    expect((await today.getTodayPlan(at(2))).done).toEqual({ writing: 0, flashcards: 1, practice: 1 });
  });

  it('rebuilds a writing memory from the reviews after the last Back to New only', async () => {
    const id = kanjiId('火');
    for (let day = 1; day <= 3; day += 1) await writing.recordWritingReview(id, false, { now: at(day).toISOString() });
    await writing.setLeitnerStatus(id, null);
    await writing.recordWritingReview(id, true, { now: fromToday(1).toISOString() });
    const memory = () => mockDb.getFirstAsync('SELECT stability, difficulty, reps, lapses FROM writing_progress WHERE kanji_id = ?', id);
    const fresh = await memory();
    expect(fresh).toMatchObject({ reps: 1, lapses: 0 });
    // As after restoring an older backup: the row has no memory, the log has all four reviews.
    await mockDb.runAsync('UPDATE writing_progress SET stability = NULL WHERE kanji_id = ?', id);
    await writing.rebuildWritingMemory();
    expect(await memory()).toEqual(fresh);
  });
});
