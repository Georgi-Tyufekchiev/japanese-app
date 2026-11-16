/**
 * The breakdown with the morphological analysis as a second opinion (docs/breakdown.md 6.3, 6.5): sentences whose
 * plain split was wrong and that the analysis fixes, each pinned with and without it. Skipped until `npm run db:build`
 * and `npm run parser:load -- 2.1.2` have been run.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const SCRATCH = path.resolve(__dirname, '../../../.etl-cache/parser/unidic-2.1.2.sqlite');
const describeIfBuilt = hasDictionary && fs.existsSync(SCRATCH) ? describe : describe.skip;

/** "piece=dictionary word" for words, "piece" for grammar, "piece=?" for unknown; punctuation dropped. */
function summary(breakdown) {
  return breakdown.pieces
    .filter((p) => p.kind !== 'punctuation')
    .map((p) => p.text + (p.kind === 'word' ? `=${p.match.word.word}` : p.kind === 'unknown' ? '=?' : ''))
    .join(' ');
}

describeIfBuilt('breakdown with the morphological analysis', () => {
  const { breakDownTexts } = require('../breakdown');
  const { analyse } = require('../../../utils/parse/lattice');
  const { openMorphDictionary } = require('../../../scripts/parser/nodeDictionary');
  let morph;
  let hybrid;

  beforeAll(() => {
    morph = openMorphDictionary('2.1.2');
    hybrid = { analyse: (text) => analyse(text, morph) };
  });
  afterAll(() => morph.close());
  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  // [text, plain split (wrong), split with the analysis]
  it.each([
    ['彼は大きな家と車をもっている。', '彼=彼 は 大きな=大きな 家=家 と 車=車 を もって=以て いる=いる', '彼=彼 は 大きな=大きな 家=家 と 車=車 を もっている=持つ'],
    ['森を抜ける小道があります。', '森=森 を 抜ける=抜く 小道=小道 が あります=有る', '森=森 を 抜ける=抜ける 小道=小道 が あります=有る'],
    ['彼は吹き飛ばされた。', null, '彼=彼 は 吹き飛ばされた=吹き飛ばす'],
  ])('%s', async (text, plain, better) => {
    const [without] = await breakDownTexts([text]);
    const [withAnalysis] = await breakDownTexts([text], hybrid);
    if (plain !== null) expect(summary(without)).toBe(plain);
    expect(summary(withAnalysis)).toBe(better);
  });

  // Spoken forms (docs/breakdown.md 7.4) with the analysis too: it read 分かんない as its own word and っ as unknown.
  it.each([
    ['そんなこと言ったって、しょうがないじゃん。', 'そんな=そんな こと=事 言ったって=言う しょうがない=しょうがない じゃん'],
    ['何言ってんのかさっぱりわかんない。', '何=何 言ってん=言う の か さっぱり=さっぱり わかんない=分かる'],
    ['いや、わかんねーよ。', 'いや=いや わかんねー=分かる よ'],
    ['ええっ、うそでしょ？', 'ええっ=ええ うそ=うそ でしょ=でしょう'],
    ['足はいたって達者です。', '足=足 は いたって=至って 達者です=達者'],
    ['今、日付変更線越えたって。', '今=今 日付=日付 変更=変更 線=線 越えた=越える って'],
  ])('reads the spoken %s', async (text, expected) => {
    const [withAnalysis] = await breakDownTexts([text], hybrid);
    expect(summary(withAnalysis)).toBe(expected);
  });

  // Words the analysis spells or files differently (信ずる, 感ずる; 切れ under 切る) must stay the dictionary's own verb.
  it.each([
    ['君を信じて待つ。', '君=君 を 信じて=信じる 待つ=待つ'],
    ['何も感じない。', '何=何 も 感じない=感じる'],
    ['紐が切れずに残った。', '紐=紐 が 切れずに=切れる 残った=残る'],
    ['空が晴れた。', '空=空 が 晴れた=晴れる'],
  ])('keeps %s right', async (text, expected) => {
    const [withAnalysis] = await breakDownTexts([text], hybrid);
    expect(summary(withAnalysis)).toBe(expected);
  });

  // The PC reader's breakdown has the analysis, so each pattern must still be found in its own example with it
  // (made-ni and sou-desu-ka once were not, docs/breakdown.md 6.5).
  it('recognises every grammar pattern in its own example', async () => {
    const { GRAMMAR_PATTERNS, findPattern } = require('../../../utils/grammarPatterns');
    const { parseRubyText, rubyPlainText } = require('../../../utils/ruby');
    const texts = GRAMMAR_PATTERNS.map((p) => rubyPlainText(parseRubyText(p.example.ja)));
    const results = await breakDownTexts(texts, hybrid);
    const missed = GRAMMAR_PATTERNS.filter((p, i) => findPattern(p, results[i].pieces).length === 0).map(
      (p, i) => `${p.id}: ${summary(results[GRAMMAR_PATTERNS.indexOf(p)])}`,
    );
    expect(missed).toEqual([]);
  });

  it('leaves the plain result alone when no analysis is passed', async () => {
    const [a] = await breakDownTexts(['私は学生です。']);
    expect(summary(a)).toBe('私=私 は 学生=学生 です');
  });
});
