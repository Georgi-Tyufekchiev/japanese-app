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
  // The Words tab's search (one spelling per entry), as the phone and Onigi Reader search.
  const searchWords = (text) =>
    require('../words').searchWordsInGroup(text, require('../../../types/words').NO_WORD_FILTERS, 50);
  const examples = require('../examples');
  const grammar = require('../grammar');
  const writing = require('../writing');
  const wordStates = require('../wordStates');
  const savedLines = require('../savedLines');
  const { getCardExample } = require('../cardExample');
  const { getPattern } = require('../../../utils/grammarPatterns');
  const { EXAMPLE_BAND, nearDuplicateKey } = require('../../../utils/exampleRanking');

  const find = async (text) => (await searchWords(text)).find((w) => w.word === text);
  const texts = (list) => list.map((e) => e.sentence.japanese);

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  /** A fixed learner: a few kanji started, nothing else known. */
  async function startKanji(literals) {
    for (const k of await queries.getKanjiSummaries(literals)) await writing.setLeitnerStatus(k.id, 2);
  }

  it.each([
    [134493000, [10596523]], // 女 is part of 女の子
    [157815000, [13946753, 1198158]], // 九時間 reads くじかん, and a separate source sentence has a typo
    [157984000, [112736]], // 十歳 reads じゅっさい
    [157935000, [1049205]], // 三 is a digit of 三十分
  ])('excludes the rejected replacement examples for %i without hiding the word', async (wordId, rejected) => {
    for (const humanOnly of [false, true]) {
      const rows = await queries.getSentencesForWord(wordId, 100, { humanOnly });
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.filter((row) => rejected.includes(row.id))).toEqual([]);
    }
  });

  it('keeps half hours but never teaches はん inside ごはん as 半', async () => {
    const half = await find('半');
    for (const humanOnly of [false, true]) {
      const rows = await queries.getSentencesForWord(half.id, 100, { humanOnly });
      expect(rows.some((row) => row.japanese.includes('時半'))).toBe(true);
      expect(rows.map((row) => row.id)).not.toContain(10917230);
    }
  });

  it('shows no plain 私 (わたし) as an example of わたくし, and no 零時 as one of ゼロ', async () => {
    const WATAKUSHI = 284239000;
    const ZERO = 283996202;
    expect(await queries.getSentencesForWord(WATAKUSHI, 100)).toEqual([]);
    expect((await examples.getWordExamples(131111000, 5)).length).toBe(5);
    const zero = await queries.getSentencesForWord(ZERO, 100);
    expect(zero.length).toBeGreaterThan(5);
    expect(zero.filter((row) => !row.japanese.includes('ゼロ'))).toEqual([]);
  });

  // [the word, a sentence where its kanji belongs to another word or is read another way, one that stays]
  it.each([
    ['生', 'なま', 9826845, null], // 生徒
    ['実', 'み', 10141109, null], // 実は
    ['形', 'かたち', 467354, null], // 人形
    ['一月', 'ひとつき', 10192046, null], // いちがつ
    ['辛い', 'からい', 142853, null], // つらい
    ['南', 'みなみ', 10199585, 11329104], // 南下; 南アメリカ stays
    ['女', 'おんな', 3596646, 124065], // 女の子; 女の医者 stays
    ['後', 'あと', 3024539, 163669], // 後ほど; 私の後に stays
    ['口', 'くち', null, 11287556], // 口にしない is the mouth's own idiom
  ])('%s (%s) is not taught by a sentence that has another word', async (word, reading, wrong, right) => {
    const { id } = await mockDb.getFirstAsync('SELECT id FROM words WHERE word = ? AND reading = ? ORDER BY common DESC, id', word, reading);
    const ids = (await queries.getSentencesForWord(id, 100)).map((row) => row.id);
    expect(ids.length).toBeGreaterThan(0);
    if (wrong) expect(ids).not.toContain(wrong);
    if (right) expect(ids).toContain(right);
  });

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
      eat: ['このオレンジ食べてもいいですか。', 'アイスクリームあるけど、食べる？', 'ネズミがチーズを食べちゃったよ。'],
      school: ['何で学校に行かないといけないの？', 'もうそろそろ学校へ行く時間です。', '学校に遅刻したことなんてないよ。'],
      // 30 Nov 2026: 行きたくないのも is the nominal 〜の now (no-nominal detects …のも), so a plainer line comes third.
      tai: ['何かおいしいものが食べたいな。', 'テレビで今何がやってるか見たい。', 'どうしても行きたくないんだよ。'],
      teIru: ['私が何をしているかわかりますか。', '私は１日中テニスをしていました。', 'テレビがその間ずっとついていた。'],
    });
  });

  it("counts grammar beyond the learner's lesson and hard kana words as hurdles (猫, 料理)", async () => {
    await startKanji(['日', '本', '人', '大', '学', '生', '先', '私', '食', '見', '行', '何']);
    const cat = await find('猫');
    const cooking = await find('料理');
    const first = async (word) => (await examples.getWordExamples(word.id, 1))[0].sentence.japanese;
    await grammar.updateGrammarSettings({ lesson: 10 });
    const atTen = { cat: await first(cat), cooking: await first(cooking) };
    // A line that writes 猫 in kanji comes before one in katakana (じゃあ、ネコの世話は誰がするの。), whatever its hurdles.
    expect(atTen).toEqual({ cat: 'これは、ある猫についての物語です。', cooking: 'おいしそうな料理ですね。' });
    // The lines the old ranking chose: 〜として, 〜たかった, なぁ; 〜となると and かなわない.
    expect(Object.values(atTen)).not.toContain('猫として生まれたかったなぁ。');
    expect(Object.values(atTen)).not.toContain('料理となると中国人にはかなわないね。');
    // At lesson 30 〜たい, the plain past and 〜たことがある are met: only として is left, and fewer unstarted kanji decide.
    await grammar.updateGrammarSettings({ lesson: 30 });
    expect({ cat: await first(cat), cooking: await first(cooking) }).toEqual({ cat: '猫として生まれたかったなぁ。', cooking: 'メキシコ料理って食べたことある？' });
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
    // Strong: a hard item, whose sentence may hold any kanji.
    await writing.setLeitnerStatus('校'.codePointAt(0), 4);
    const [item] = await require('../drills').getClozeDrill({ count: 1, source: { kind: 'started' } });
    expect(item.sentence.masked).toMatch(/^(私は|これは)/);
    expect(item.sentence.masked).toContain('〇');
    expect(item.sentence.englishAi).toBe(false);

    // A line the AI on the PC translated keeps saying so.
    const lines = await savedLines.getSavedLines();
    for (const [i, saved] of lines.entries()) {
      // Saved anew: the AI's English never replaces a person's on a line that is there.
      await savedLines.deleteSavedLine(saved.key);
      await savedLines.saveLine({ ...line, text: saved.text, wordId: saved.wordId, sourceRef: saved.sourceRef, translation: 'By the AI.', translationBy: 'ai:test' }, new Date(Date.UTC(2026, 9, 3, 0, i)));
    }
    const [marked] = await require('../drills').getClozeDrill({ count: 1, source: { kind: 'started' } });
    expect(marked.sentence).toMatchObject({ english: 'By the AI.', englishAi: true });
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
