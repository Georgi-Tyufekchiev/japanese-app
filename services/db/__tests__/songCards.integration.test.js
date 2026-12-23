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

  it('the grammar of a lesson in the songs: only from songs broken down by this version', async () => {
    const songs = require('../songs');
    const { currentDictVersion } = require('../songImport');
    const { getSongPatternLines } = require('../songPatternLines');
    const piece = (surface, wordId, patterns) => ({ surface, reading: null, kind: wordId ? 'word' : 'grammar', wordId, gloss: 'g', furigana: [{ text: surface, reading: null }], ...(patterns ? { patterns } : {}) });
    const pieces = [piece('世界', await idOf('世界', 'せかい')), piece('も', null, ['mo-also']), piece('未来', await idOf('未来', 'みらい'))];
    const lines = JSON.stringify([{ i: 0, tMs: 1000, text: '世界も未来', jp: true, repeat: 1, firstIndex: 0, pieces }]);
    const add = (lrclibId, title) => songs.addSong({ lrclibId, artist: 'Invented', title, durationSec: 60, synced: true, lrc: '[00:01.00]世界も未来' }, new Date(2026, 11, 1));
    expect(await getSongPatternLines(['mo-also'], 1)).toEqual([]);
    const [now, before] = [await add(1, 'Invented - Now'), await add(2, 'Before')];
    await songs.setSongLines(now, lines, await currentDictVersion());
    await songs.setSongLines(before, lines, 'f1|old');
    const got = await getSongPatternLines(['mo-also', 'wa-topic'], 1);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ slug: String(now), title: 'Now', line: 0, patternId: 'mo-also', english: null });
    expect(await getSongPatternLines([], 1)).toEqual([]);
  });
});
