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

  // Sounds and names in watched lines (docs/breakdown.md 7.6.1): a sound stays apart from the kanji after it (はっ|薄), real
  // misses stay unknown (こっ; おぼしき and ちまえ are read since 7.6.3), an interjection UniDic tags is one (あちゃー);
  // UniDic's people's names of two or more characters are names, with a reading only when one morpheme covers the name
  // (憂太 is ゆう + ふとし to it); 好キダ (好きだ) is not one.
  it.each([
    ['うおおーっ！', 'う=sound おおーっ=おお'],
    ['ギャアアアアアアアア', 'ギャアアアアアアアア=sound'],
    ['はっ薄刃とおぼしき娘が現れました', 'はっ=sound 薄刃=薄刃 と おぼしき=思しい 娘=娘 が 現れました=現れる'],
    ['分かってんだろもう こっからは', '分かってん=分かる だろ=だろう もう=もう こっ=? から は'],
    ['潰れちまえよ!!', '潰れちまえ=潰れる よ'],
    ['あちゃーこいつは', 'あちゃー=あっちゃ こいつ=こいつ は'],
    // UniDic's one proper noun of two kanji is a name (7.6.8), no longer 乙 + 骨.
    ['乙骨憂太の心を解かす', '乙骨=name:おっこつ 憂太=name: の 心=心 を 解かす=解かす'],
    ['私ハ!!鉄ノ味ガ好キダ!!', '私=私 ハ=? 鉄=鉄 ノ=? 味=味 ガ=? 好=好 キダ=?'],
    ['ケンは去年アメリカに行った', 'ケン=name: は 去年=去年 アメリカ=アメリカ に 行った=行く'],
    // 7.6.4: an interjection UniDic tags needs a sound's shape (ほな is "well then"); laughter is a sound.
    ['ほな 俺ら行くわ', 'ほな=ほな 俺ら=俺ら 行く=行く わ'],
    // 7.6.7: a nickname before ちゃん is a name and the ちゃん no cut word; laughter UniDic cuts is one sound.
    ['あの あもちゃんっていう…', 'あの=あの あも=name: ちゃん=ちゃん っていう=っていう'],
    ['ハハハハハ…', 'ハハハハハ=sound'],
    ['アインシュタインにとって', 'アインシュタイン=name: にとって=に取って'],
    ['本当に すいませんでした', '本当に=本当 すいませんでした=すいません'],
    // A whole katakana run read only as a less common word is UniDic's person's name (7.6.6 took the label away).
    ['ペリーは来航した', 'ペリー=name: は 来航した=来航'],
    // An ending opening katakana read as hiragana is no grammar: ヤンボー is not やん + 棒.
    ['ヤンボーのことは', 'ヤンボー=? の こと=事 は'],
    ['ハハハハッ…', 'ハハハハッ=sound'],
    // 7.6.8: one UniDic proper noun of two kanji or more is a name or a place, not single kanji; a cry the dictionary knows
    // with a long vowel and っ; a verb's ます-stem compound noun never stops the verb going on; Kansai よる as よん; てって.
    ['山田君との対戦', '山田=name:やまだ 君=君 と の 対戦=対戦'],
    ['軽井沢に行った', '軽井沢=name:かるいざわ に 行った=行く'],
    ['鈴木さんと田中さん', '鈴木=name:すずき さん=さん と 田中=name:たなか さん=さん'],
    ['へえ～', 'へえ～=sound'],
    ['わあーっ！', 'わあーっ=わあ'],
    ['いや～っ', 'いや～っ=いや'],
    ['うわぁ', 'うわぁ=うわ'],
    ['おいしい～', 'おいしい～=美味しい'],
    ['聴聞会は報道関係者を閉め出して', '聴聞会=聴聞会 は 報道=報道 関係者=関係者 を 閉め=閉める 出して=出す'],
    ['何しよんねん', '何=何 しよん=する ねん'],
    ['持ってってくれる', '持ってってくれる=持つ'],
  ])('sounds and names: %s', async (text, expected) => {
    const [line] = await breakDownTexts([text], hybrid);
    const shown = line.pieces
      .filter((p) => p.kind !== 'punctuation')
      .map((p) => p.text + (p.kind === 'word' ? `=${p.match.word.word}` : p.kind === 'unknown' ? (p.name ? `=name:${p.name.readings[0] ?? ''}` : p.sound ? '=sound' : '=?') : ''))
      .join(' ');
    expect(shown).toBe(expected);
  });

  // A split the morpheme agrees with is not cut (docs/breakdown.md 7.6.4): a compound UniDic has and the dictionary hasn't,
  // the last word running on with its ending; a command and its よ; the past and its って; a proper noun. A wrong split
  // stays cut (変 + わん for 変わん).
  it.each([
    ['いえ 仕事帰りだったんで', '仕事 帰り'],
    ['俺は ゴミ捨ててから帰るんで', 'ゴミ 捨てて'],
    ['褒め言葉', '褒め 言葉'],
    ['〈それなら 頑張れよ〉', '頑張れ'],
    ['〈もう分かったって！〉', '分かった って'],
  ])('does not cut %s', async (text, words) => {
    const [line] = await breakDownTexts([text], hybrid);
    for (const word of words.split(' ')) expect([word, line.pieces.find((p) => p.text === word)?.cut]).toEqual([word, undefined]);
  });
  // あんかけ is no longer split (7.6.8: a kana word that is the analysis's one morpheme, as the dictionary spells it).
  it('still cuts a wrong split', async () => {
    const [line] = await breakDownTexts(['嘘泣きはたまーにやるから'], hybrid);
    expect(line.pieces.find((p) => p.text === 'たまー')?.cut).toBe(true);
    const [whole] = await breakDownTexts(['あんかけかもよ？'], hybrid);
    expect(whole.pieces.map((p) => p.text)).toContain('あんかけ');
  });

  // 7.6.7: UniDic's particle たって after a verb is the past and its って (言った + って, not 言 + っ + たって); 変わん is 変わる.
  it.each([
    ['ああだこうだ 言ったって', 'ああ=ああ だ こう=こう だ 言った=言う って'],
    ['変わんのに金は必要だろう！', '変わん=変わる のに 金=金 は 必要=必要 だろう'],
    // A long ー after hiragana is the piece before's, never a piece of its own (UniDic still cuts たま there).
    ['嘘泣きはたまーにやるから', '嘘泣き=嘘泣き は たまー=たま✂ に やる=やる から'],
  ])('reads %s', async (text, expected) => {
    const [line] = await breakDownTexts([text], hybrid);
    const shown = line.pieces
      .filter((p) => p.kind !== 'punctuation')
      .map((p) => p.text + (p.kind === 'word' ? `=${p.match.word.word}${p.cut ? '✂' : ''}` : p.kind === 'unknown' ? '=?' : ''))
      .join(' ');
    expect(shown).toBe(expected);
  });

  // Spoken forms (docs/breakdown.md 7.4) with the analysis too: it read 分かんない as its own word and っ as unknown.
  it.each([
    ['そんなこと言ったって、しょうがないじゃん。', 'そんな=そんな こと=事 言ったって=言う しょうがない=しょうがない じゃん'],
    ['何言ってんのかさっぱりわかんない。', '何=何 言ってん=言う の か さっぱり=さっぱり わかんない=分かる'],
    ['いや、わかんねーよ。', 'いや=いや わかんねー=分かる よ'],
    ['ええっ、うそでしょ？', 'ええっ=ええっ うそ=うそ でしょ=でしょう'],
    ['足はいたって達者です。', '足=足 は いたって=至って 達者です=達者'],
    ['今、日付変更線越えたって。', '今=今 日付変更線=日付変更線 越えた=越える って'],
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
