/**
 * Grammar patterns against the built dictionary: each pattern's own example must be recognised by the
 * sentence breakdown, and the corpus must give real examples. Skipped until `npm run db:build` has run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('grammar patterns', () => {
  const { GRAMMAR_PATTERNS, findPattern } = require('../../../utils/grammarPatterns');
  const { parseRubyText, rubyPlainText } = require('../../../utils/ruby');
  const breakdown = require('../breakdown');
  const grammar = require('../grammar');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it('recognises every pattern in its own example', async () => {
    const texts = GRAMMAR_PATTERNS.map((p) => rubyPlainText(parseRubyText(p.example.ja)));
    const results = await breakdown.breakDownTexts(texts);
    const missed = GRAMMAR_PATTERNS.filter((p, i) => findPattern(p, results[i].pieces).length === 0).map(
      (p, i) => `${p.id}: ${texts[GRAMMAR_PATTERNS.indexOf(p)]}`,
    );
    expect(missed).toEqual([]);
  });

  it('finds corpus examples that really use the pattern', async () => {
    const without = [];
    for (const pattern of GRAMMAR_PATTERNS) {
      const examples = await grammar.getPatternExamples(pattern, 3);
      if (examples.length === 0) without.push(pattern.id);
      for (const e of examples) expect(e.highlight.length).toBeGreaterThan(0);
    }
    expect(without).toEqual([]);
  }, 60000);

  it('leaves out the sentences a pattern only looks like', async () => {
    // [pattern, sentence it must not be found in, sentence it must still be found in]
    const cases = [
      ['hazu', '私は要点をはずさない。', '彼はすぐ戻るはずです。'],
      ['hazu', '私の胸は期待にはずむ。', '４０近いはずだ。'],
      ['to-conditional', 'もう行かないと。', 'この絵を見ると必ず亡き母を思い出す。'],
      ['you-ni', 'うだるように暑い。', '忘れないようにメモします。'],
      ['you-ni', '死んだように倒れた。', '落ちないようにロープを握りしめた。'],
      ['to-iu-called', '何という驚き。', '「さくら」という店を知っていますか。'],
      ['kara-made', 'もう遅いから。', '駅から学校まで歩きます。'],
      ['made-ni', 'ご参考までに。', '六時までに戻る。'],
      ['passive', '何泊されますか。', '橋は大水で流された。'],
    ];
    const results = await breakdown.breakDownTexts(cases.flatMap(([, no, yes]) => [no, yes]));
    const wrong = [];
    cases.forEach(([id, no, yes], i) => {
      const pattern = GRAMMAR_PATTERNS.find((p) => p.id === id);
      if (findPattern(pattern, results[i * 2].pieces).length > 0) wrong.push(`${id} found in ${no}`);
      if (findPattern(pattern, results[i * 2 + 1].pieces).length === 0) wrong.push(`${id} missed in ${yes}`);
    });
    expect(wrong).toEqual([]);
  });

  it('finds the pattern in the learner’s own sentences', async () => {
    await breakdown.addToBreakdownHistory('雨が降っています');
    await breakdown.addToBreakdownHistory('猫が好き');
    const pattern = GRAMMAR_PATTERNS.find((p) => p.id === 'te-iru');
    const mine = await grammar.getPatternInHistory(pattern);
    expect(mine.map((e) => e.breakdown.text)).toEqual(['雨が降っています']);
  });
});

describeIfBuilt('こそあど and pronouns', () => {
  const { KOSOADO, PRONOUNS } = require('../../../utils/kosoado');
  const words = require('../words');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it('finds a dictionary word for the forms in the tables', async () => {
    const entries = [
      ...KOSOADO.flatMap((row) => row.forms.map((form) => ({ text: form.text }))),
      ...PRONOUNS.map((p) => ({ text: p.text, reading: p.reading })),
    ];
    const found = await words.findWordsFor(entries);
    const missing = entries.filter((e) => !found.has(e.reading ? `${e.text}|${e.reading}` : e.text));
    // Not common in JMdict (っち forms), or not the spelling's main reading (わたくし): shown without a link.
    expect(missing.map((e) => e.reading ?? e.text)).toEqual(['こっち', 'そっち', 'あっち', 'どっち', 'わたくし']);
  });
});

describeIfBuilt('Making questions', () => {
  const { QUESTION_WORDS, WAYS_TO_ASK, STATEMENT_TO_QUESTION } = require('../../../utils/questions');
  const { getPattern, findPattern } = require('../../../utils/grammarPatterns');
  const { parseRubyText, rubyPlainText } = require('../../../utils/ruby');
  const breakdown = require('../breakdown');
  const grammar = require('../grammar');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it('finds corpus sentences for every question word', async () => {
    const without = [];
    for (const word of QUESTION_WORDS) {
      const examples = await grammar.getProbeExamples(word.probe, 3);
      if (examples.length === 0) without.push(word.text);
      for (const e of examples) expect(e.highlight.length).toBeGreaterThan(0);
    }
    expect(without).toEqual([]);
  }, 60000);

  it('breaks every way to ask, and every question made from a statement, into the pattern it names', async () => {
    const items = [
      ...WAYS_TO_ASK.map((w) => ({ text: w.example.ja, patternId: w.patternId })),
      ...STATEMENT_TO_QUESTION.map((p) => ({ text: p.question, patternId: p.patternId })),
    ];
    const plain = items.map((item) => rubyPlainText(parseRubyText(item.text)));
    const results = await breakdown.breakDownTexts(plain);
    const missed = items
      .filter((item, i) => findPattern(getPattern(item.patternId), results[i].pieces).length === 0)
      .map((item) => `${item.patternId}: ${item.text}`);
    expect(missed).toEqual([]);
  });
});

describeIfBuilt('Connectors', () => {
  const { STARTERS, CLAUSE_CONNECTORS } = require('../../../utils/connectors');
  const { getPattern, findPattern } = require('../../../utils/grammarPatterns');
  const { parseRubyText, rubyPlainText } = require('../../../utils/ruby');
  const breakdown = require('../breakdown');
  const grammar = require('../grammar');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it('finds corpus sentences that open with each starter', async () => {
    const without = [];
    for (const s of STARTERS) {
      const examples = await grammar.getProbeExamples(s.probe, 3);
      if (examples.length === 0) without.push(s.text);
      for (const e of examples) expect(e.highlight.length).toBeGreaterThan(0);
    }
    // No sentence of the corpus opens with なのに (checked in dict.db): its example on the page is hand-written.
    expect(without).toEqual(['なのに']);
  }, 60000);

  it('breaks every clause connector example into the pattern it names', async () => {
    const plain = CLAUSE_CONNECTORS.map((c) => rubyPlainText(parseRubyText(c.example.ja)));
    const results = await breakdown.breakDownTexts(plain);
    const missed = CLAUSE_CONNECTORS.filter((c, i) => findPattern(getPattern(c.patternId), results[i].pieces).length === 0).map((c) => `${c.patternId}: ${c.example.ja}`);
    expect(missed).toEqual([]);
  });

  it('labels ところで and つまり as connectors, and leaves から / のに / けど to their patterns', async () => {
    const texts = ['ところで、元気ですか。', '疲れたから、寝る。', '勉強したのに、わからない。', '行きたいけど、時間がない。', '彼は私の叔父です。つまり、母の弟です。'];
    const results = await breakdown.breakDownTexts(texts);
    const kinds = (i) => results[i].pieces.filter((p) => p.kind === 'grammar').map((p) => `${p.text}:${p.grammar.kind}`);
    expect(kinds(0)).toContain('ところで:conjunction');
    expect(kinds(4)).toContain('つまり:conjunction');
    // The three patterns the new starters could have swallowed are still found, in their own sentences and the corpus.
    for (const [i, id] of [[1, 'kara-node'], [2, 'noni'], [3, 'kedo']]) {
      expect([id, findPattern(getPattern(id), results[i].pieces).length > 0]).toEqual([id, true]);
      expect([id, (await grammar.getPatternExamples(getPattern(id), 3)).length > 0]).toEqual([id, true]);
    }
  });
});
