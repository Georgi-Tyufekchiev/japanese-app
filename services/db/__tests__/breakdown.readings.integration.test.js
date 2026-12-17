/**
 * The dev lines of the hand-judged readings (services/db/__eval__/readings.heldout.json) against the built dictionary: which
 * dictionary word a kana form is read as (the Kansai やった, オカン, すんだ). The held-out lines are only counted by the eval
 * (readings.eval.js), never pinned here. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
const { loadReadings, failures } = require('../__testSupport__/readingsCheck');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('readings of kana forms (dev lines)', () => {
  const { dev } = loadReadings();

  it.each(dev.map((item) => [item.line, item]))('%s', async (_line, item) => {
    mockDb = createNodeDatabase();
    const { breakDownTexts } = require('../breakdown');
    const [result] = await breakDownTexts([item.line], {});
    expect(failures(result.pieces, item.expect)).toEqual([]);
  });
});
