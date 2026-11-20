/**
 * The speaking test's dialogue data against the built dictionary (docs/speaking.md 3.3): the word sources, their
 * words with knowledge, and per line the words used and not yet met. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('speaking test dialogue data', () => {
  const speakingTest = require('../speakingTest');
  const queries = require('../queries');
  const words = require('../words');
  const myWords = require('../myWords');
  const wordStates = require('../wordStates');
  const { pickDialogueWords } = require('../../../utils/dialoguePrompt');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  async function wordIds(...entries) {
    const found = await words.findWordsFor(entries);
    return entries.map((e) => found.get(e.reading ? `${e.text}|${e.reading}` : e.text).id);
  }

  it('offers My words and the lists that hold words', async () => {
    const [cat] = await wordIds({ text: '猫', reading: 'ねこ' });
    const full = await queries.createCustomList('Animals');
    await queries.addWordsToList(full, [cat]);
    await queries.createCustomList('Empty');
    expect(await speakingTest.getDialogueSources()).toEqual([
      { source: { kind: 'mine' }, name: 'My words', wordCount: 0 },
      { source: { kind: 'list', id: full }, name: 'Animals', wordCount: 1 },
    ]);
  });

  it('gives a source’s words with their knowledge, and the prompt takes the known first', async () => {
    const [cat, park, quiet] = await wordIds(
      { text: '猫', reading: 'ねこ' },
      { text: '公園', reading: 'こうえん' },
      { text: '静か', reading: 'しずか' },
    );
    await myWords.addMyWords([cat, park, quiet]);
    await wordStates.setWordKnown(quiet, true);
    const got = await speakingTest.getDialogueSourceWords({ kind: 'mine' });
    expect(got.map((w) => w.id).sort()).toEqual([cat, park, quiet].sort());
    // In My words a word is being learned; a known mark wins; a な-adjective keeps its な.
    expect(got.find((w) => w.id === quiet)).toEqual({ id: quiet, form: '静かな', knowledge: 'known' });
    expect(got.find((w) => w.id === cat).knowledge).toBe('learning');
    expect(pickDialogueWords(got)[0].form).toBe('静かな');
  });

  it('says per line which prompt words it used and which words are not yet met', async () => {
    const [cat, park, walk] = await wordIds(
      { text: '猫', reading: 'ねこ' },
      { text: '公園', reading: 'こうえん' },
      { text: '散歩', reading: 'さんぽ' },
    );
    await myWords.addMyWords([cat]);
    const source = [
      { id: cat, form: '猫', knowledge: 'learning' },
      { id: park, form: '公園', knowledge: 'new' },
    ];
    const [first, second] = await speakingTest.getDialogueLineWords(['私は公園で猫を見ました。', 'いっしょに散歩しませんか。'], source);
    expect(first.used).toEqual(['猫', '公園']);
    // 私 is a basic; 猫 is in My words (learning); 公園 and 見る were never met.
    expect(first.unmet).toEqual(expect.arrayContaining(['公園']));
    expect(first.unmet).not.toContain('私');
    expect(first.unmet).not.toContain('猫');
    expect(second.used).toEqual([]);
    expect(second.unmet).toContain('散歩');
    expect(walk).toBeGreaterThan(0);
    expect(await speakingTest.getDialogueLineWords([], source)).toEqual([]);
  });

  it('takes こんにちは as a basic although the breakdown finds 今日は, and never counts the prefix 御 (お元気)', async () => {
    const [line] = await speakingTest.getDialogueLineWords(['こんにちは。お元気ですか？'], []);
    expect(line.unmet).not.toContain('今日は');
    expect(line.unmet).not.toContain('御');
    expect(line.unmet).toContain('元気');
  });

  it('gives each line furigana that spells the line exactly', async () => {
    const lines = ['私は公園で猫を見ました。', 'A：いっしょに散歩しませんか？ 明日、駅で会いましょう！'];
    const result = await speakingTest.getDialogueLineWords(lines, []);
    result.forEach(({ furigana }, i) => expect(furigana.map((s) => s.text).join('')).toBe(lines[i]));
    expect(result[0].furigana.map((s) => s.reading ?? s.text).join('')).toBe('わたしはこうえんでねこをみました。');
  });

  it('reads what was heard, so another spelling of a phrase still matches by sound', async () => {
    const [a, b] = await speakingTest.getHeardReadings(['わかりません。', '毎朝コーヒーを飲みます。']);
    expect(a).toBe('わかりません。');
    expect(b).toBe('まいあさコーヒーをのみます。');
    expect(await speakingTest.getHeardReadings(['', ' '])).toEqual([]);
  });

  it('gives a source’s words for the recognition test: studied first, kana words in kana with their kanji accepted', async () => {
    const [cat, park, quiet, thanks] = await wordIds(
      { text: '猫', reading: 'ねこ' },
      { text: '公園', reading: 'こうえん' },
      { text: '静か', reading: 'しずか' },
      { text: '沢山', reading: 'たくさん' },
    );
    const list = await queries.createCustomList('Test');
    await queries.addWordsToList(list, [cat, park, quiet, thanks]);
    await wordStates.setWordKnown(quiet, true);
    const got = await speakingTest.getSpeakingWords({ kind: 'list', id: list });
    expect(got[0]).toMatchObject({ text: '静か', reading: 'しずか' });
    expect(got.map((w) => w.text)).toEqual(expect.arrayContaining(['猫', '公園', 'たくさん']));
    expect(got.find((w) => w.text === 'たくさん').accept).toEqual(['沢山']);
    expect(got.every((w) => w.english.length > 0)).toBe(true);
    expect(await speakingTest.getSpeakingWords({ kind: 'list', id: list }, 2)).toHaveLength(2);
  });

  it('names the grammar each line uses, in course order, with its lesson', async () => {
    const [line] = await speakingTest.getDialogueLineWords(['一緒に公園へ行きませんか。'], []);
    const ids = line.patterns.map((p) => p.id);
    expect(ids).toContain('masenka');
    const invite = line.patterns.find((p) => p.id === 'masenka');
    expect(invite.name).toBe('〜ませんか / 〜ましょう');
    expect(invite.lesson).toEqual(expect.any(Number));
    const lessons = line.patterns.map((p) => p.lesson ?? 99);
    expect(lessons).toEqual([...lessons].sort((a, b) => a - b));
  });
});
