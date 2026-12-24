/**
 * The "known" count of the Lists page's rows, against the built assets/dict.db. Skipped until `npm run db:build`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('getListKnownCounts', () => {
  const queries = require('../queries');
  const words = require('../words');
  const { getListKnownCounts, setWordsKnown } = require('../wordStates');

  const idOf = async (text) => (await words.findWordsFor([{ text }])).get(text).id;

  it('counts the known words of each list, leaving out lists with none', async () => {
    mockDb = createNodeDatabase();
    const [eat, drink] = await Promise.all([idOf('食べる'), idOf('飲む')]);
    const food = await queries.createCustomList('Food');
    const other = await queries.createCustomList('Other');
    await queries.addWordsToList(food, [eat, drink]);
    await queries.addWordsToList(other, [drink]);
    await setWordsKnown([eat], true);
    expect(await getListKnownCounts()).toEqual(new Map([[food, 1]]));
  });
});
