/**
 * The breakdown `npm run tatoeba:link` writes links from (etl/__testSupport__/linkChain.js): the phone's corrections run
 * over it, and a word the words around leave doubtful is not written. Invented lines; skipped when dict.db isn't built.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../../../services/db/__testSupport__/nodeDatabase');
const { linkRecord } = require('../tatoebaLinks');

let mockDb;
jest.mock('../../../services/db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('the breakdown the Tatoeba lines are linked from', () => {
  const link = async (text) => {
    const { breakDownTexts } = require('../../../services/db/breakdown');
    const { correctedPieces } = require('../__testSupport__/linkChain');
    const [pieces] = await correctedPieces(await breakDownTexts([text]));
    return JSON.parse(linkRecord(1, text, pieces));
  };
  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it('writes the word the words around say', async () => {
    const need = (await link('お金がいる。')).words.map((w) => w[0]);
    expect(need).toContain(154664000);
    expect(need).not.toContain(157798099);
    expect((await link('猫がいる。')).words.map((w) => w[0])).toContain(157798099);
  }, 60000);

  it('writes no doubtful word, and does not count it as unknown', async () => {
    const record = await link('君にかける。');
    expect(record.words.map((w) => w[1])).toEqual(['君']);
    expect(record.unknown).toBe(0);
    // the thing that is done says which かける: 鍵をかける is to lock
    expect((await link('鍵をかける。')).words.map((w) => w[1])).toEqual(['鍵', 'かける']);
  }, 60000);

  it('corrects a line as the phone does', async () => {
    const ids = async (text) => (await link(text)).words.map((w) => w[0]);
    expect(await ids('段々暗くなった。')).toContain(159735000);
    expect(await ids('2日間待った。')).toContain(146290001);
  }, 60000);
});
