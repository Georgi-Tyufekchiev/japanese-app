/** @jest-environment node */
/**
 * A line saved for a word stands for it in an exercise only when the word is in it (docs/japanese-quality.md 5). What was saved,
 * the card and its history are never touched.
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('lines saved for a word', () => {
  const { searchWordsInGroup } = require('../words');
  const { NO_WORD_FILTERS } = require('../../../types/words');
  const { saveLine, getSavedLines } = require('../savedLines');
  const { savedLinesOf } = require('../savedLineEvidence');
  const { getCardExample } = require('../cardExample');
  const writing = require('../writing');
  const queries = require('../queries');

  const find = async (text, reading) => (await searchWordsInGroup(text, NO_WORD_FILTERS, 50)).find((w) => w.word === text && (!reading || w.reading === reading));
  const save = (wordId, text, day) =>
    saveLine({ text, translation: '', translationBy: null, card: null, wordId, sourceKind: 'song', sourceRef: '1', sourceTitle: 'A song', startMs: null, endMs: null }, new Date(Date.UTC(2026, 11, day)));

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  it('a word cut out of another by an old version loses the line as its example, and keeps it saved', async () => {
    const under = await find('下', 'した');
    await save(under.id, 'あしたは何日ですか。', 1);
    expect((await savedLinesOf(under.id)).map((l) => l.says)).toEqual(['no']);
    expect(await getCardExample([], under.id)).toBeNull();
    expect((await getSavedLines({ wordId: under.id })).map((l) => l.text)).toEqual(['あしたは何日ですか。']);
  });

  it('takes the newest line that says the word, before a newer one that does not', async () => {
    const under = await find('下', 'した');
    await save(under.id, '机の下に猫がいます。', 1);
    await save(under.id, 'あしたは何日ですか。', 2);
    expect(await getCardExample([], under.id)).toMatchObject({ proven: true, saved: { text: '机の下に猫がいます。' } });
  });

  it('a cloze question never uses a line its word is not in', async () => {
    const school = await find('学校');
    for (const k of await queries.getKanjiSummaries(['校'])) await writing.setLeitnerStatus(k.id, 4);
    for (const w of await queries.getWordsForKanji('校'.codePointAt(0), 50)) await save(w.id, w.id === school.id ? '学校に行きます。' : '猫がいます。', 1);
    const items = await require('../drills').getClozeDrill({ count: 10, source: { kind: 'started' } });
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) expect(item.sentence?.masked ?? '').not.toBe('猫がいます。');
  });

  it('never offers a kanji that spells the word as well', async () => {
    const { getClozeDrill } = require('../drills');
    for (const k of await queries.getKanjiSummaries(['暑', '熱', '町', '街', '会', '合'])) await writing.setLeitnerStatus(k.id, 2);
    const items = await getClozeDrill({ count: 20, source: { kind: 'started' } });
    const forms = async (word, reading) => mockDb.getAllAsync('SELECT 1 FROM words WHERE word = ? AND reading = ?', word, reading);
    for (const { word, target, choices } of items) {
      for (const c of choices) if (c !== target.literal) expect([word.word, c, (await forms(word.word.split(target.literal).join(c), word.reading)).length]).toEqual([word.word, c, 0]);
    }
  });
});
