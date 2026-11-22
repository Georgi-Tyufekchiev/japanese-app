/**
 * Matching what was heard against the built dictionary (docs/speaking.md 3.2, the shared voice pieces of V1): the
 * readings of what the recogniser wrote, and a word matched by spelling or by sound. Skipped until `npm run db:build`
 * has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('matching what was heard', () => {
  const voiceMatch = require('../voiceMatch');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('reads what was heard, so another spelling of a phrase still matches by sound', async () => {
    const [a, b] = await voiceMatch.getHeardReadings(['わかりません。', '毎朝コーヒーを飲みます。']);
    expect(a).toBe('わかりません。');
    expect(b).toBe('まいあさコーヒーをのみます。');
    expect(await voiceMatch.getHeardReadings(['', ' '])).toEqual([]);
  });

  it('matches by spelling first, then by the reading of what was heard', async () => {
    const coffee = { text: '毎朝コーヒーを飲みます', reading: 'まいあさこーひーをのみます' };
    expect(await voiceMatch.matchHeardWord(coffee, { transcript: '毎朝コーヒーを飲みます。', alternatives: [] })).toEqual({
      matched: true,
      byReading: false,
    });
    expect(await voiceMatch.matchHeardWord(coffee, { transcript: 'まいあさ珈琲をのみます', alternatives: [] })).toEqual({
      matched: true,
      byReading: true,
    });
  });

  it('lets a homophone pass, and misses another word', async () => {
    const bridge = { text: '橋', reading: 'はし' };
    expect(await voiceMatch.matchHeardWord(bridge, { transcript: '箸', alternatives: [] })).toEqual({ matched: true, byReading: true });
    expect(await voiceMatch.matchHeardWord(bridge, { transcript: '駅', alternatives: [] })).toEqual({ matched: false });
    expect(await voiceMatch.matchHeardWord(bridge, { transcript: '', alternatives: [] })).toEqual({ matched: false });
  });
});
