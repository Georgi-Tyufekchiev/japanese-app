/**
 * List words join My words (November 2026): every way a word goes into a list also puts it in My words, in the same
 * transaction; taking it out of My words leaves its lists alone; and once per device the words already in a list
 * join, except those the learner took out of My words on purpose. Against the built dict.db; skipped until
 * `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('list words join My words', () => {
  const queries = require('../queries');
  const myWords = require('../myWords');
  const flashcards = require('../flashcards');
  const at = (day, hour = 12) => new Date(2026, 9, day, hour);
  const find = async (word) => (await queries.searchWords(word)).find((w) => w.word === word);
  const mine = async () => (await myWords.getMyWords()).map((w) => w.word).sort();

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('adds a word put in a list by hand to My words; taking it out of either leaves the other', async () => {
    const taberu = await find('食べる');
    const listId = await queries.createCustomList('Lesson 1');
    expect(await queries.setWordInList(listId, taberu.id, true)).toBe(true);
    expect(await myWords.isMyWord(taberu.id)).toBe(true);
    // Out of My words: still in the list; put in the list again (no change), it stays out of My words.
    await myWords.removeMyWord(taberu.id);
    expect((await queries.getWordsInList(listId)).map((w) => w.id)).toEqual([taberu.id]);
    expect(await queries.setWordInList(listId, taberu.id, true)).toBe(false);
    expect(await myWords.isMyWord(taberu.id)).toBe(false);
    // Out of the list: My words keeps it.
    await myWords.addMyWords([taberu.id]);
    await queries.setWordInList(listId, taberu.id, false);
    expect(await myWords.isMyWord(taberu.id)).toBe(true);
  });

  it('adds words put in a list together (the selection bar, Onigi Reader) to My words, in their order', async () => {
    const ids = [];
    for (const word of ['学校', '先生', '学生']) ids.push((await find(word)).id);
    const listId = await queries.createCustomList('Class');
    expect(await queries.addWordsToList(listId, ids)).toBe(3);
    const rows = await mockDb.getAllAsync('SELECT word_id FROM my_words ORDER BY added_at, word_id');
    expect(rows.map((r) => r.word_id)).toEqual(ids);
    // The new My words are new cards of the Words queue, in that order.
    const queue = await flashcards.getFlashcardQueue({ ...(await flashcards.getFlashcardSettings()), myWordsNewPerDay: 10 }, at(1), 'mine');
    expect(queue.fresh.map((c) => c.refId)).toEqual(ids);
  });

  it('adds imported words to My words, whatever the old myWords option says', async () => {
    const wordImport = require('../wordImport');
    const items = [];
    for (const word of ['食べる', '飲む']) items.push({ wordId: (await find(word)).id, kind: 'verbs' });
    const result = await wordImport.importWords('Import', items, { myWords: false, split: false }, at(1));
    expect(result.addedToMyWords).toBe(2);
    expect(await mine()).toEqual(['食べる', '飲む'].sort());
    // Again: nothing new to the list, nothing new to My words.
    expect((await wordImport.importWords('Import', items, { split: false }, at(2))).addedToMyWords).toBe(0);
  });

  it('adds the words of the course and core lists to My words', async () => {
    const presets = require('../coursePresets');
    const { COURSE_PRESETS } = require('../../../utils/coursePresets');
    const course = await presets.addCourseLists(COURSE_PRESETS[0], 2);
    expect(await myWords.countMyWords()).toBe(course.words);
    const core = await presets.addCoreLists(500);
    const inLists = await mockDb.getFirstAsync('SELECT COUNT(DISTINCT word_id) AS n FROM word_list_items');
    expect(core.words).toBe(500);
    expect(await myWords.countMyWords()).toBe(inLists.n);
  });

  it('adds words from a photo to My words when they go into a list', async () => {
    const photoWords = require('../photoWords');
    const taberu = await find('食べる');
    const result = await photoWords.addPhotoWords({ kind: 'newList', name: 'Photo' }, [{ wordId: taberu.id, example: null }], at(1));
    expect(result.added).toBe(1);
    expect(await myWords.isMyWord(taberu.id)).toBe(true);
  });

  describe('the one-time backfill', () => {
    /** Words in a list the way an older version left them: not in My words. */
    const listedBefore = async (words) => {
      const listId = await queries.createCustomList('MNN 1-8 · nouns');
      const ids = [];
      for (const [i, word] of words.entries()) {
        const w = await find(word);
        await mockDb.runAsync(
          'INSERT INTO word_list_items (list_id, word_id, added_at) VALUES (?, ?, ?)',
          listId,
          w.id,
          new Date(Date.UTC(2026, 9, 1 + i)).toISOString(),
        );
        ids.push(w.id);
      }
      return ids;
    };

    it('adds the list words not in My words, skips those taken out on purpose, and runs once', async () => {
      const [gakkou, sensei, gakusei] = await listedBefore(['学校', '先生', '学生']);
      // 先生 was taken out of My words on purpose (its tombstone).
      await myWords.addMyWords([sensei]);
      await myWords.removeMyWord(sensei);
      // 学生 is in a second list, added earlier there: it joins as of the earlier time.
      const other = await queries.createCustomList('Other');
      await mockDb.runAsync('INSERT INTO word_list_items (list_id, word_id, added_at) VALUES (?, ?, ?)', other, gakusei, '2026-09-01T00:00:00.000Z');

      expect(await myWords.addListWordsToMyWordsOnce()).toBe(2);
      const rows = await mockDb.getAllAsync('SELECT word_id, added_at FROM my_words ORDER BY word_id');
      expect(rows).toEqual(
        [
          { word_id: gakkou, added_at: '2026-10-01T00:00:00.000Z' },
          { word_id: gakusei, added_at: '2026-09-01T00:00:00.000Z' },
        ].sort((a, b) => a.word_id - b.word_id),
      );
      // Once per device: a later launch does nothing, and running it again changes nothing either.
      await mockDb.runAsync('DELETE FROM my_words WHERE word_id = ?', gakkou);
      expect(await myWords.addListWordsToMyWordsOnce()).toBe(0);
      expect(await myWords.isMyWord(gakkou)).toBe(false);
      await mockDb.runAsync('INSERT INTO my_words (word_id, added_at) VALUES (?, ?)', gakkou, '2026-10-01T00:00:00.000Z');
      await mockDb.runAsync("DELETE FROM device_state WHERE key = 'listWordsInMyWords'");
      const before = await mockDb.getAllAsync('SELECT * FROM my_words ORDER BY word_id');
      expect(await myWords.addListWordsToMyWordsOnce()).toBe(0);
      expect(await mockDb.getAllAsync('SELECT * FROM my_words ORDER BY word_id')).toEqual(before);
      expect(await myWords.isMyWord(sensei)).toBe(false);
    });

    it('is not learner data (no backup carries its mark), and a newer removal on another device wins the sync', async () => {
      const backup = require('../backup');
      const { mergeSnapshots } = require('../syncMerge');
      const [gakkou] = await listedBefore(['学校']);
      // The other device, before this one updates: the word is not in My words there, and it is taken out on purpose
      // after it was put in the list (as if it had been added to My words there and removed again).
      const remote = await backup.createUserDataSnapshot();
      remote.tombstones = [...remote.tombstones, { entity: 'myWord', key: String(gakkou), deletedAt: '2026-10-15T00:00:00.000Z' }];

      await myWords.addListWordsToMyWordsOnce();
      const local = await backup.createUserDataSnapshot();
      expect(local.myWords.map((w) => w.wordId)).toEqual([gakkou]);
      expect(JSON.stringify(local)).not.toContain('listWordsInMyWords');
      // The backfill joined as of the list time (1 Oct), so the 15 Oct removal wins, both ways round.
      expect(mergeSnapshots(local, remote).myWords).toEqual([]);
      expect(mergeSnapshots(remote, local).myWords).toEqual([]);
      // Both devices backfilling give the same rows.
      expect(mergeSnapshots(local, local).myWords).toEqual(local.myWords);
    });
  });

  it('takes only My words into a mixed review from a list', async () => {
    const taberu = await find('食べる');
    const nomu = await find('飲む');
    const listId = await queries.createCustomList('Verbs');
    await queries.addWordsToList(listId, [taberu.id, nomu.id]);
    await myWords.removeMyWord(nomu.id);
    const mix = await flashcards.getMixedFlashcards(
      { kanji: 0, verbs: 5, adjectives: 0, verbListId: listId, adjectiveListId: null, extraLists: [{ listId, count: 5 }] },
      at(1),
    );
    expect(mix.verbs.map((c) => c.refId)).toEqual([taberu.id]);
    expect(mix.extras.flat()).toEqual([]);
  });
});
