/**
 * The shared example-sentence choice (docs/example-sentences.md 5) against the built dictionary, for a fixed learner
 * state. Skipped until `npm run db:build` has run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('example sentences for the learner', () => {
  const queries = require('../queries');
  const examples = require('../examples');
  const grammar = require('../grammar');
  const writing = require('../writing');
  const wordStates = require('../wordStates');
  const savedLines = require('../savedLines');
  const { getCardExample } = require('../cardExample');
  const { getPattern } = require('../../../utils/grammarPatterns');
  const { EXAMPLE_BAND, nearDuplicateKey } = require('../../../utils/exampleRanking');

  const find = async (text) => (await queries.searchWords(text)).find((w) => w.word === text);
  const texts = (list) => list.map((e) => e.sentence.japanese);

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  /** A fixed learner: a few kanji started, nothing else known. */
  async function startKanji(literals) {
    for (const k of await queries.getKanjiSummaries(literals)) await writing.setLeitnerStatus(k.id, 2);
  }

  it('orders a word\'s sentences by quality inside the band, the same every time', async () => {
    const eat = await find('食べる');
    const sentences = await queries.getSentencesForWord(eat.id);
    expect(sentences.length).toBeGreaterThanOrEqual(8);
    expect(sentences.length).toBeLessThanOrEqual(12);
    const inBand = (s) => s.japanese.length >= EXAMPLE_BAND.min && s.japanese.length <= EXAMPLE_BAND.max;
    // Band first, then quality (descending) inside each group.
    const flags = sentences.map(inBand);
    expect(flags).toEqual([...flags].sort((a, b) => Number(b) - Number(a)));
    const qualities = sentences.filter(inBand).map((s) => s.quality);
    expect(qualities).toEqual([...qualities].sort((a, b) => b - a));
    expect(await queries.getSentencesForWord(eat.id)).toEqual(sentences);
  });

  it('ranks a word\'s examples for the learner: fewer unknown words first, no near-duplicates, stable', async () => {
    const eat = await find('食べる');
    const none = await examples.getWordExamples(eat.id, 5);
    expect(none).toHaveLength(5);
    for (const e of none) {
      expect(e.pieces.map((p) => p.text).join('')).toBe(e.sentence.japanese);
      expect(e.highlight.every((i) => e.pieces[i].match.word.id === eat.id)).toBe(true);
    }
    expect(new Set(none.map((e) => nearDuplicateKey(e.sentence.japanese))).size).toBe(5);
    expect(texts(await examples.getWordExamples(eat.id, 5))).toEqual(texts(none));

    // Learning what the first line holds keeps it on top; a line the learner can read fully now leads.
    const target = none[none.length - 1];
    const view = await examples.getLearnerView([]);
    expect(view.startedKanji.size).toBe(0);
    const ids = target.pieces.flatMap((p) => (p.kind === 'word' && p.match.word.id !== eat.id ? [p.match.word.id] : []));
    await wordStates.setWordsKnown(ids, true);
    const after = await examples.getWordExamples(eat.id, 5);
    const knowledge = await wordStates.getWordKnowledge(ids);
    const unknown = (e) =>
      e.pieces.filter((p) => p.kind === 'word' && p.match.word.id !== eat.id && /\p{Script=Han}/u.test(p.text) && (knowledge.get(p.match.word.id) ?? 'new') === 'new').length;
    expect(unknown(after[0])).toBe(0);
  });

  it('pins the examples of a few words and patterns for a fixed learner', async () => {
    await startKanji(['日', '本', '人', '大', '学', '生', '先', '私', '食', '見', '行', '何']);
    const eat = await find('食べる');
    const school = await find('学校');
    const pins = {
      eat: texts(await examples.getWordExamples(eat.id, 3)),
      school: texts(await examples.getWordExamples(school.id, 3)),
      tai: (await grammar.getPatternExamples(getPattern('tai'), 3)).map((e) => e.breakdown.text),
      teIru: (await grammar.getPatternExamples(getPattern('te-iru'), 3)).map((e) => e.breakdown.text),
    };
    expect(pins).toEqual({
      eat: ['この犬は何でもほとんど食べます。', '私はまだ朝食を食べていません。', 'ライオンはウサギをひと口で食べた。'],
      school: ['彼らはいつも学校をサボっています。', '私は彼と学校に行くのが常でした。', '２度と学校に遅れてはいけません。'],
      tai: ['そこでお会いしたかったのですが。', 'すなわち彼はそれをしたくないのだ。', 'すぐに大阪に行ってもらいたい。'],
      teIru: ['あなたはアルバイトをしているの。', 'その犯人はまだつかまっていない。', '１日中テニスをしていたのだから。'],
    });
  });

  it("keeps a word's card back stable until the word is known, then rotates it by day among the best three", async () => {
    const eat = await find('食べる');
    const sentences = await queries.getSentencesForWord(eat.id);
    const day = (n) => new Date(2026, 10, 1 + n, 12);
    const chosen = async (n) => (await getCardExample(sentences, eat.id, day(n))).sentence.japanese;

    const stable = await Promise.all([0, 1, 2, 3, 4, 5].map(chosen));
    expect(new Set(stable).size).toBe(1);
    expect(stable[0]).toBe((await examples.getWordExamples(eat.id, 1))[0].sentence.japanese);

    await wordStates.setWordKnown(eat.id, true);
    const best3 = texts(await examples.getWordExamples(eat.id, 3));
    const rotating = [];
    for (let n = 0; n < 30; n += 1) rotating.push(await chosen(n));
    expect(new Set(rotating).size).toBeGreaterThan(1);
    for (const text of rotating) expect(best3).toContain(text);
    expect(await chosen(3)).toBe(await chosen(3));
  });

  it("shows the learner's saved line on the card back and in the cloze drill before the corpus", async () => {
    const school = await find('学校');
    const line = {
      text: '私は学校に行きます。',
      translation: 'I go to school.',
      card: null,
      wordId: school.id,
      sourceKind: 'youtube',
      sourceRef: 'abc',
      sourceTitle: 'A video',
      startMs: 1000,
      endMs: 3000,
    };
    await savedLines.saveLine(line, new Date(Date.UTC(2026, 9, 1)));
    const sentences = await queries.getSentencesForWord(school.id);
    expect((await getCardExample(sentences, school.id)).sentence.japanese).toBe('私は学校に行きます。');

    // The only started kanji is 校: every common word with it has a saved line, so the question uses it.
    await startKanji(['校']);
    for (const w of await queries.getWordsForKanji('校'.codePointAt(0), 50)) {
      if (w.id !== school.id) await savedLines.saveLine({ ...line, text: `これは${w.word}です。`, wordId: w.id, sourceRef: String(w.id) }, new Date(Date.UTC(2026, 9, 2)));
    }
    const [item] = await require('../drills').getClozeDrill(1, 'hard');
    expect(item.sentence.masked).toMatch(/^(私は|これは)/);
    expect(item.sentence.masked).toContain('〇');
  });

  it("keeps a pattern's corpus examples in the band, without near-duplicates, with their English", async () => {
    const examples3 = await grammar.getPatternExamples(getPattern('tai'), 3);
    expect(new Set(examples3.map((e) => nearDuplicateKey(e.breakdown.text))).size).toBe(examples3.length);
    for (const e of examples3) {
      expect(e.breakdown.text.length).toBeGreaterThanOrEqual(EXAMPLE_BAND.min);
      expect(e.breakdown.text.length).toBeLessThanOrEqual(EXAMPLE_BAND.max);
      expect(e.english).toBeTruthy();
    }
    expect(await grammar.getPatternInSavedLines(getPattern('tai'), 3)).toEqual([]);
  });
});
