/**
 * "Is it in one of my lists?" against the built assets/dict.db: the search finds only words and kanji that
 * are in a list or in My words, with the lists that hold each. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('findInLists', () => {
  const queries = require('../queries');
  const myWords = require('../myWords');
  const words = require('../words');
  const { findInLists } = require('../listSearch');

  const idOf = async (text) => (await words.findWordsFor([{ text }])).get(text).id;
  const wordIds = (results) => results.words.map((r) => r.word.id);

  let lessonId;
  let foodId;
  let eat;
  let drink;
  let read;

  beforeEach(async () => {
    mockDb = createNodeDatabase();
    [eat, drink, read] = await Promise.all([idOf('食べる'), idOf('飲む'), idOf('読む')]);
    lessonId = await queries.createCustomList('Lesson 7');
    foodId = await queries.createCustomList('Food');
    await queries.addWordsToList(lessonId, [eat, read]);
    await queries.addWordsToList(foodId, [eat, drink]);
    await myWords.addMyWords([eat]);
  });

  it('finds a word by its spelling, kana, romaji or English, with every list that holds it', async () => {
    for (const query of ['食べる', 'たべる', 'タベル', 'taberu', 'eat']) {
      const found = await findInLists(query);
      const hit = found.words.find((r) => r.word.id === eat);
      expect(hit).toBeDefined();
      expect(hit.lists.map((l) => l.name)).toEqual(['Food', 'Lesson 7']);
      expect(hit.lists.map((l) => l.id)).toEqual([foodId, lessonId]);
      expect(hit.inMyWords).toBe(true);
    }
  });

  it('only returns what is listed: a dictionary word in no list and not in My words is left out', async () => {
    const found = await findInLists('eat');
    expect(wordIds(found)).toContain(eat);
    const unlisted = await idOf('見る');
    expect(wordIds(await findInLists('見る'))).not.toContain(unlisted);
    expect(wordIds(await findInLists('miru'))).not.toContain(unlisted);
  });

  it('says whether a word is in My words, and finds a word that is only in My words', async () => {
    // Put in a list, a word joins My words; taken out of My words, it is still found in its list.
    const found = await findInLists('のむ');
    expect(found.words.find((r) => r.word.id === drink)).toMatchObject({ inMyWords: true });
    await myWords.removeMyWord(drink);
    expect((await findInLists('のむ')).words.find((r) => r.word.id === drink)).toMatchObject({ inMyWords: false });
    const onlyMine = await idOf('見る');
    await myWords.addMyWords([onlyMine]);
    const mine = (await findInLists('みる')).words.find((r) => r.word.id === onlyMine);
    expect(mine).toMatchObject({ inMyWords: true, lists: [] });
  });

  it('finds less common words too', async () => {
    const rare = await mockDb.getFirstAsync(
      "SELECT id, word FROM words WHERE common = 0 AND id % 100 <> 99 AND length(word) = 2 AND word GLOB '*[一-龥]*' LIMIT 1",
    );
    expect(rare).not.toBeNull();
    await myWords.addMyWords([rare.id]);
    expect(wordIds(await findInLists(rare.word))).toContain(rare.id);
  });

  it('finds a kanji in a list by its literal, reading or meaning', async () => {
    const writing = '休'.codePointAt(0);
    await queries.setKanjiInList(lessonId, writing, true);
    for (const query of ['休', 'やす', 'yasu', 'rest']) {
      const found = await findInLists(query);
      const hit = found.kanji.find((r) => r.kanji.id === writing);
      expect(hit).toBeDefined();
      expect(hit.lists).toEqual([{ id: lessonId, name: 'Lesson 7' }]);
    }
    // A kanji that is in no list is not found.
    expect((await findInLists('学')).kanji).toEqual([]);
  });

  it('returns nothing for an empty or unmatched query', async () => {
    expect(await findInLists('   ')).toEqual({ words: [], kanji: [] });
    expect((await findInLists('qzxqzxqzx')).words).toEqual([]);
  });

  it('forgets a list that was deleted', async () => {
    await queries.deleteCustomList(foodId);
    const hit = (await findInLists('taberu')).words.find((r) => r.word.id === eat);
    expect(hit.lists.map((l) => l.name)).toEqual(['Lesson 7']);
  });
});
