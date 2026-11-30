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

  it('keeps the false positives of the 30 Nov 2026 corpus scan out, and the true ones in (precision safeguard)', async () => {
    // [pattern, sentences it must not be found in, sentences it must be found in]: real corpus lines from the scan
    // (.private/grammar-scan), one set per detection fix. A new false positive of a fixed pattern goes in the first list.
    const cases = [
      ['shi', ['わたしはうまく秘密を聞き出した。', 'ママがわたしにかわいい人形を買ってくれた。', 'その知らせは間違っていたらしい。'], ['歳だし病気持ちだ。', '時間もあるし、ちょっと僕の部屋によっていかないか？']],
      ['noni', ['地下鉄から出るのに私はもがいた。', 'ここは、砂の城を作るのにちょうどいい。', '学ぶのに遅すぎることはない。'], ['夏服を着ればいいのに。', '雨がザアザア降りだしたのに、私たちはピクニックを続けることにしました。']],
      ['to-conditional', ['あなたが成功すると確信している。', 'ガリレオは地球は動いていると主張した。', '彼は先月、スピーチコンテストで優勝したと発表した。'], ['２匹のうさぎを追いかけると両方ともとらえられない。', '例えを上げると話が分かり易くなる。']],
      ['to-and', ['トムは探偵に尾行されていると思っている。', '先生は地球は丸いと言った。', '彼女は私が金を盗んだと言って告訴した。'], ['招待客の中には市長とその夫人がいた。']],
      ['command', ['あれはとても複雑な機械だ。', '玄関の鍵、かけ忘れた。', '彼は部屋の片付けをした。'], ['三分間目を閉じなさい。', 'くたばれ、畜生野郎！', '私語をやめて話を聞け。']],
      ['sou-desu-ka', ['お嬢さんは試験に合格なさったそうですね。', '一雨きそうですね。'], ['そうですね。一概には言えませんね。']],
      ['sou-looks', ['彼は先月、スピーチコンテストで優勝したそうだ。', '私は彼女の電話番号を探し出そうとした。'], ['それって、すごくリスクが高そう。', '午後には雨が降りそうだ。']],
      ['sou-hearsay', [], ['彼は先月、スピーチコンテストで優勝したそうだ。', '新しいレストランが出来たそうだ。']],
      ['dake-wa', ['コートを探してます。背が低いので、丈は短めで、なるべくすっきりしたデザインのものを。'], ['とにかく義務だけは果たした。']],
      ['nagara', ['しかしながら、彼の言葉は全然信用されなかった。', 'トムは生まれながらのアスリートだ。'], ['友達とボイスチャットをしながらゲームをした。']],
      ['kara-made', ['今日はふざけてばかりいるんだから。', '順番が来るまで待ちなさい。', '妹はせっかちだから、よく忘れ物をする。'], ['ここからタクシーで間に合う。', '博物館までどのくらいありますか。']],
      ['temo', ['僕は、何としても君の助けが必要なんだ。', 'ウインドウズ９５がまたしても壊れてくれたのです。', '卵は武器としても使える。'], ['いまさら嘆いても、それこそ、後の祭だよ。', 'たとえ条件付きの妥協策だとしても、何も決めないよりはましだ。']],
      ['qword-mo', ['誰もがその実験は失敗に終わると予想していた。', '何もかもいつも通りだ。'], ['誰もそれについて話したがらなかった。']],
      // Forms the breakdown splits: the pattern must still be found.
      ['te-kudasai', [], ['部屋を出るときは電灯を消して下さい。']],
      ['naide-kudasai', [], ['私のことは心配しないで下さい。']],
      ['te-hoshii', [], ['この織物を染めて欲しいのです。', '返金して欲しい。']],
      ['nakereba', [], ['総理は辞職しなければならなかった。', '私は賛同しなければならなかった。']],
      ['you-da', [], ['歯石がたまっているようです。', '彼の顔は大福のようだった。']],
      ['hazu', [], ['彼女がそんなことをしたはずがない。']],
      ['kara-node', [], ['今日はふざけてばかりいるんだから。', 'あの人って大ざっぱな性格だからね。', '君は未成年だから入れません。']],
      // The patterns added the same day (superlative, naide, tara-ba-ii, keigo, te-itadakemasenka, wa-ga-adj).
      ['superlative', ['彼は一番の親友だ。', '私は一番下の部屋に泊まった。'], ['私は地中海が一番好きです。', 'どの季節が一番好きですか。']],
      ['naide', ['展示品に手を触れないでください。', '心配しないで。'], ['彼はその手紙を開封しないで送り返した。', '彼女はろくに食べないで席を立った。']],
      ['tara-ba-ii', ['夏服を着ればいいのに。', '席を確保するには列に並びさえすればいい。'], ['何をすればいいのか教えてください。', 'どこで乗り換えればいいでしょうか。']],
      ['keigo-respectful', ['私はお金持ちになりたいです。', '彼は大きな市立病院に勤務しておられます。'], ['お客様は全員お帰りになりました。', 'お子さんはいらっしゃいますか？']],
      ['keigo-humble', ['その飛行機は申し分のない着陸をした。'], ['お名前を伺ってもよろしいですか。', 'この荷物をお持ちします。']],
      ['te-itadakemasenka', ['喜んでいただけてよかったです。'], ['地下鉄の駅までの道順を教えていただけませんか。', '搭乗券を見せていただけますか。']],
      ['wa-ga-adj', ['私は犬が好きです。', 'サミはさつまいもが大好きです。', '彼は雨が降ると言った。'], ['彼女は口が軽い。', '私の父は口数が少ない。']],
    ];
    const lines = cases.flatMap(([, no, yes]) => [...no, ...yes]);
    const results = await breakdown.breakDownTexts(lines);
    const wrong = [];
    let at = 0;
    for (const [id, no, yes] of cases) {
      const pattern = GRAMMAR_PATTERNS.find((p) => p.id === id);
      for (const text of no) if (findPattern(pattern, results[at++].pieces).length > 0) wrong.push(`${id} found in ${text}`);
      for (const text of yes) if (findPattern(pattern, results[at++].pieces).length === 0) wrong.push(`${id} missed in ${text}`);
    }
    expect(wrong).toEqual([]);
  }, 60000);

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
