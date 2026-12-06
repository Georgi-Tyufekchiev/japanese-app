/**
 * The things each counter counts (Counters & numbers): every one is a common dictionary word, so its pill opens the
 * word page. Skipped until `npm run db:build` has run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('counted things', () => {
  const { COUNTERS } = require('../../../utils/numbers');
  const { parseRubyText, rubySpokenText, stripRuby } = require('../../../utils/ruby');
  const words = require('../words');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it('finds a dictionary word for every example, with the shown reading', async () => {
    const things = COUNTERS.flatMap((c) => c.examples ?? []);
    expect(things.length).toBeGreaterThan(20);
    const entries = things.map((t) => ({ text: t.entry ?? stripRuby(t.ja), reading: rubySpokenText(parseRubyText(t.ja)) }));
    const found = await words.findWordsFor(entries);
    expect(entries.filter((e) => !found.has(`${e.text}|${e.reading}`))).toEqual([]);
  });
});
