/**
 * A word saved from a song on its card: asked in kana when it is usually written so, and what Reels ask of the dictionary.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

(hasDictionary ? describe : describe.skip)('words of songs on cards', () => {
  const flashcards = require('../flashcards');
  const myWords = require('../myWords');
  const { getWordCosts } = require('../songGlosses');
  const { DEFAULT_FLASHCARD_SETTINGS } = require('../../../types/review');
  const idOf = async (word, reading) => (await mockDb.getFirstAsync('SELECT id FROM words WHERE word = ? AND reading = ?', word, reading)).id;

  beforeEach(async () => {
    mockDb = await createNodeDatabase();
  });

  it('a word usually written in kana is asked in kana, a word in kanji as it is', async () => {
    const you = await idOf('貴方', 'あなた');
    const always = await idOf('何時も', 'いつも');
    const world = await idOf('世界', 'せかい');
    await myWords.addMyWords([you, always, world], new Date(2026, 11, 1));
    const { fresh } = await flashcards.getFlashcardQueue(DEFAULT_FLASHCARD_SETTINGS, new Date(2026, 11, 2, 12), 'mine');
    const card = (id) => fresh.find((c) => c.refId === id);
    expect(card(you)).toMatchObject({ label: 'あなた', written: '貴方', reading: 'あなた', furigana: [] });
    expect(card(always).label).toBe('いつも');
    expect(card(world).label).toBe('世界');
    expect(card(world).written).toBeUndefined();
    expect(card(world).furigana.length).toBeGreaterThan(0);
  });

  it('a word costs what its level says, and nothing breaks without the dictionary', async () => {
    const [you, future] = [await idOf('貴方', 'あなた'), await idOf('未来', 'みらい')];
    const costs = await getWordCosts([you, future]);
    expect(costs.get(you)).toBe(0); // N5
    expect(costs.get(future)).toBe(2); // N3
    mockDb = { getAllAsync: () => Promise.reject(new Error('closed')) };
    expect((await getWordCosts([you])).size).toBe(0);
  });
});
