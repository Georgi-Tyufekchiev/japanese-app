/**
 * The sentence card's code-made parts (utils/sentenceCard.ts) over real breakdowns: phrases with their roles,
 * what describes what, the sentence type and the notes. Keep these passing when tuning the card or the
 * breakdown. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

/** "phrase[role]" for each phrase, then the type. */
const summary = (card) => `${card.phrases.map((p) => `${p.text}[${p.role}]`).join(' ')} | ${card.type.label}`;

describeIfBuilt('sentence card', () => {
  const breakdown = require('../breakdown');
  const { sentenceCards } = require('../../../utils/sentenceCard');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  const cardsOf = async (text) => sentenceCards((await breakdown.breakDownText(text)).pieces);

  it.each([
    ['私は毎朝コーヒーを飲みます。', '私は[topic] 毎朝[adverb] コーヒーを[object] 飲みます[predicate] | A statement · polite'],
    [
      '先生に言われたことを、まだ全然やっていません。',
      '先生に[case] 言われた[describes] ことを[object] まだ[adverb] 全然[adverb] やっていません[predicate] | A statement · polite',
    ],
    ['駅に着いたら、電話してください。', '駅に[case] 着いたら[condition] 電話してください[predicate] | A request · polite'],
    [
      'あの時嘘をついてごめんなさい。',
      'あの[describes] 時[adverb] 嘘をついて[connector] ごめんなさい[predicate] | An apology · polite',
    ],
    ['昨日、友達と映画を見に行きました。', '昨日[adverb] 友達と[case] 映画を[object] 見に[connector] 行きました[predicate] | A statement · polite'],
    ['日本に来てから、もう三年になります。', '日本に[case] 来てから[connector] もう[adverb] 三年に[case] なります[predicate] | A statement · polite'],
    ['そんなこと知らねえよ。', 'そんな[describes] こと[loose] 知らねえ[predicate] よ[ending] | A statement · rough'],
    ['逃げちゃダメだ。', '逃げちゃダメだ[predicate] | Telling someone not to · plain'],
    [
      '夜空に光る星を数えて、君を待っていた。',
      '夜空に[case] 光る[describes] 星を[object] 数えて[connector] 君を[object] 待っていた[predicate] | A statement · plain',
    ],
    ['窓を開けてもいいですか。', '窓を[object] 開けてもいいですか[predicate] | A question · polite'],
  ])('%s', async (text, expected) => {
    const [card] = await cardsOf(text);
    expect(summary(card)).toBe(expected);
  });

  it('gives each sentence its own card', async () => {
    const cards = await cardsOf('何してんの？早く行こうよ。');
    expect(cards.map((c) => c.type.label)).toEqual(['A question · casual', 'An invitation · plain']);
  });

  it('marks the clause before a noun, the passive with に and plain English forms', async () => {
    const [card] = await cardsOf('先生に言われたことを、まだ全然やっていません。');
    const said = card.phrases[1];
    expect(said).toMatchObject({ label: 'describes こと', clauseStart: 0, describes: 2, english: 'was said' });
    expect(card.phrases[0].label).toBe('by (who did it, passive)');
    expect(card.phrases[5].english).toBe("isn't doing");
    expect(card.notes).toEqual(
      expect.arrayContaining([
        expect.stringContaining('全然 + negative ✓'),
        '「先生に言われた」 describes こと: in Japanese the description comes before the noun.',
        expect.stringContaining('Passive: に marks who did the action'),
      ]),
    );
  });

  it('says when a lyric sings a kanji another way, and warns about songs in general', async () => {
    const { pieces } = await breakdown.breakDownText('運命[さだめ]に逆らって');
    expect(sentenceCards(pieces, { song: true })[0].notes).toContain(
      'Sung reading: 運命 is sung さだめ here (usually うんめい).',
    );
    // Not a song (a subtitle file's ruby, a typed sentence): the same reading, without saying "sung".
    expect(sentenceCards(pieces)[0].notes).toContain('Read さだめ here: 運命 (usually うんめい).');
    // The general warning is for song lines that give no reading, and only when asked for.
    const plain = (await breakdown.breakDownText('運命に逆らって')).pieces;
    expect(sentenceCards(plain)[0].notes.join(' ')).not.toContain('Songs often read kanji freely');
    expect(sentenceCards(plain, { song: true })[0].notes[0]).toContain('Songs often read kanji freely');
    expect(sentenceCards(pieces, { song: true })[0].notes.join(' ')).not.toContain('Songs often read kanji freely');
    // No kanji, nothing to warn about.
    const kana = (await breakdown.breakDownText('ひとりであるいてゆく')).pieces;
    expect(sentenceCards(kana, { song: true })[0].notes.join(' ')).not.toContain('Songs often');
  });

  it('knows ～ぬ is a negative', async () => {
    const [card] = await cardsOf('全然知らぬ。');
    expect(card.notes.join(' ')).toContain('全然 + negative ✓');
  });

  it('explains spoken forms', async () => {
    const [card] = await cardsOf('宿題やっとかなきゃ、明日怒られちゃう。');
    expect(card.type.label).toBe('Something that must be done · casual');
    expect(card.phrases[1].english).toBe('must do in advance');
    expect(card.notes).toContain('Spoken form: やっとかなきゃ → とく = ておく (in advance); なきゃ = must, casual.');
    // The spoken forms the notes explain are not repeated as points; the passive is.
    expect(card.points.map((p) => p.pattern)).toEqual(['passive']);
  });

  it('explains ちゃダメ, a question word with も and a negative, and adverbs like 絶対に', async () => {
    expect((await cardsOf('逃げちゃダメだ。'))[0].notes).toContain(
      'Spoken form: 逃げちゃダメ → ちゃ = ては; ～てはダメ / ～てはいけない = must not.',
    );
    expect((await cardsOf('俺はもう誰にも負けない。'))[0].notes).toContain('誰にも + negative ✓: no one, not (to) anyone.');
    expect((await cardsOf('お前だけは絶対に許さない！'))[0].notes[0]).toMatch(/^絶対に: With a negative: never/);
  });

  // docs/breakdown.md 7.6.3.
  it('explains ちまう, ば said fast and the old forms of い-adjectives', async () => {
    const [rough] = await cardsOf('潰れちまえよ!!');
    expect(rough.type.politeness).toBe('rough');
    expect(rough.notes).toContain('Spoken form: 潰れちまえ → ちまう = rough てしまう (completely).');
    const [fast] = await cardsOf('見りゃわかるだろ。');
    expect(fast.phrases.find((p) => p.text === '見りゃ')?.label).toBe('if …');
    expect(fast.notes).toContain('Spoken form: 見りゃ → りゃ = れば (if).');
    const [old] = await cardsOf('まあ 近う寄れ');
    expect(old.notes).toContain('Old form: 近う → う = old く (adverb).');
  });

  // docs/breakdown.md 7.6.7.
  it('explains Kansai forms and the spoken ん', async () => {
    const [pointing] = await cardsOf('それ分からんやんか');
    expect(pointing.type.kind).toBe('pointing out');
    expect(pointing.type.politeness).toBe('casual');
    expect(pointing.notes).toContain("Kansai: やんか = じゃないか (…, isn't it?).");
    const [negative] = await cardsOf('そんなん行かへん');
    expect(negative.notes).toContain('Kansai: 行かへん → へん = ない (not).');
    expect(negative.notes).toContain('Spoken form: ん = の (explanation / one).');
    // A suffix adjective with no class in the dictionary is a predicate when inflected (らしいです, っぽくて).
    expect((await cardsOf('お土産が良いらしいですよ'))[0].phrases.find((p) => p.text === 'らしいです')?.label).toBe('main predicate');
    // The sentence-final わ: emphasis, and the verb before it the main one.
    expect((await cardsOf('観客席に席を予約したわ。'))[0].phrases.find((p) => p.text === 'わ')?.label).toBe('emphasis (sentence end)');
  });

  // docs/breakdown.md 7.6.8.
  it('explains the Kansai よる, あかん, せやったら and へんく', async () => {
    const notes = async (text) => (await cardsOf(text)).flatMap((card) => card.notes);
    expect(await notes('何しよるん')).toContain('Kansai: しよる → よる = ている (is …ing).');
    expect(await notes('寝たらあかん')).toContain('Kansai: あかん = だめ (no good / must not).');
    expect(await notes('せやったら行こ')).toContain('Kansai: せやったら = そうだったら (in that case).');
    expect(await notes('見えへんくなる')).toContain('Kansai: 見えへんくなる → へん = ない (not).');
  });

  // docs/breakdown.md 7.6.4.
  it('explains ッス and んス, and ないといけない as must', async () => {
    const [desu] = await cardsOf('いいッスね');
    expect(desu.notes).toContain('Spoken form: ッス = です (is).');
    const [nndesu] = await cardsOf('そう思ってたんスか');
    expect(nndesu.notes).toContain('Spoken form: んス = んです (explanation).');
    const [must] = await cardsOf('急に戻らないといけなくて');
    expect(must.phrases.some((p) => p.text.startsWith('戻らないといけなくて'))).toBe(true);
  });

  // docs/breakdown.md 7.4.
  it('explains past + って, rough い-adjectives and んない, and sees the negative in わかんない', async () => {
    const [even] = await cardsOf('そんなこと言ったって、しょうがないじゃん。');
    expect(even.phrases.find((p) => p.text === '言ったって')?.label).toBe('even if …');
    expect(even.notes).toContain('Spoken form: 言ったって → たって = ても (even if …).');
    const [rough] = await cardsOf('うるせえな、わかってるって。');
    expect(rough.type.politeness).toBe('rough');
    expect(rough.notes).toContain('Spoken form: うるせえ → せえ = rough さい (an い-adjective).');
    const [negative] = await cardsOf('何言ってんのかさっぱりわかんない。');
    expect(negative.notes).toContain('Spoken form: わかんない → んない = らない (not).');
    expect(negative.notes.join(' ')).toContain('さっぱり + negative ✓');
    expect(negative.notes.join(' ')).not.toContain('there is none here');
  });

  // docs/breakdown.md 7.5: card rules for spoken lines.
  const labelOf = async (text, phrase) => (await cardsOf(text))[0].phrases.find((p) => p.text === phrase)?.label;
  const typeOf = async (text) => (await cardsOf(text))[0].type.label;
  it.each([
    ['別にあんたのためにやったわけじゃないんだからね。', '別に', 'adverb (how)'],
    ['早く行こう。', '早く', 'adverb'],
    ['別にあんたのためにやったわけじゃないんだからね。', 'わけじゃないんだから', 'because …'],
    ['雨だから行かない。', '雨だから', 'because …'],
    ['うるせえな、わかってるって。', 'わかってるって', 'って at the end: insisting, or passing on what was said'],
    ['明日休みだって。', '休みだって', '…, I heard (だって: passing on what was said)'],
    ['帰ったら電話するって伝えといて。', '電話するって', 'quote: "…," (someone) says'],
    ['食べたいなら食べればいいのに。', '食べたいなら', 'if (that is so) …'],
    ['あいつが来るとは思わなかった。', '来るとは', 'that … (〜とは思わなかった: often a surprise)'],
    ['苦い薬が効くとは限らない。', '効くとは', 'not necessarily … (〜とは限らない)'],
    ['何言ってんのかさっぱりわかんない。', '言ってんのか', 'a question inside the sentence (whether / what …)'],
    ['やるしかねえだろ。', 'やるしか', 'nothing but … (with a negative: no choice but to …)'],
    ['昔のことを回想するのが好きだ。', '回想するのが', 'subject: the act of …'],
    ['俺をなめるな。', 'なめる', 'main verb'],
  ])('labels %s: %s', async (text, phrase, label) => {
    expect(await labelOf(text, phrase)).toBe(label);
  });

  it.each([
    ['こんなとこで何してんの', 'A question · casual'],
    ['何に使うの', 'A question · plain'],
    ['僕らは何を探してたんだろう', 'Wondering · casual'],
    ['近頃はいかがお過ごしでしょうか', 'A question · polite'],
    ['火星には生き物がいるのだろうか', 'Wondering · plain'],
    ['狂ったのかい', 'A question · plain'],
    // Not questions: a question word with も / にも, 何十 "many", ではないだろうか "surely".
    ['誰にも分からない', 'A statement · plain'],
    ['何千もの星が空に輝いていた', 'A statement · plain'],
    ['検査に手落ちがあったのではないだろうか', 'A statement · plain'],
    ['先輩に見られたくなかったから隠れてた。', 'A statement · casual'],
    ['帰ったら電話するって伝えといて。', 'A request · casual'],
  ])('types %s', async (text, type) => {
    expect(await typeOf(text)).toBe(type);
  });

  // Spoken questions with no mark or か (docs/breakdown.md 7.5): the cues the eval found precise, and the lines next to them
  // that stay statements.
  it.each([
    ['財布を無くしたことある', 'A question'],
    ['この前、僕が君にあったのはいつだっけ', 'A question'],
    ['自分の血液型って知ってる', 'A question'],
    ['どっちが好き', 'A question'],
    ['ライオンとトラはどこ', 'A question'],
    ['すみません、図書館はどこにありますか', 'A question'],
    ['オイルをしらべましょうか', 'A question'],
    // Statements: が kept, "I", a plain の ending (no cue), a question word with も / でも / ね or a negative.
    ['彼は何度か結婚したことがある', 'A statement'],
    ['私は知ってる', 'A statement'],
    ['口紅塗ってるの', 'A statement'],
    ['まだいくらでもある', 'A statement'],
    ['どうもおかしいね', 'A statement'],
    ['それは何物でもない', 'A statement'],
    ['動きが速い', 'A statement'],
  ])('reads %s without a mark as %s', async (text, kind) => {
    expect(await typeOf(text)).toMatch(new RegExp(`^${kind}`));
  });

  it('finds 〜たことない with が dropped, not 大したことない', async () => {
    const { findPattern, getPattern } = require('../../../utils/grammarPatterns');
    const pattern = getPattern('koto-ga-aru');
    const found = async (text) => findPattern(pattern, (await breakdown.breakDownText(text)).pieces).length > 0;
    expect(await found('見たことないやつだな。')).toBe(true);
    expect(await found('熱気球に乗ったことありますか。')).toBe(true);
    expect(await found('一食くらい食事を抜いてもたいしたことないよ。')).toBe(false);
  });

  it('does not call a たい before わけじゃない a wish', async () => {
    const [card] = await cardsOf('行きたくないわけじゃないんだけどさ。');
    expect(card.type.label).toBe('An explanation · casual');
  });

  // The meaning line: the line's key grammar points, at most 3, in sentence order (spike S6, commit 308d95f).
  it.each([
    ['ちょっと待って、財布忘れてきた！', ['忘れてきた: 〜てくる = do … and come (here); start to …']],
    [
      '行きたくないわけじゃないんだけどさ。',
      ['わけじゃない: 〜わけじゃない = it’s not (exactly) that …', 'んだ: 〜んです = it’s that …, you see', 'けど: 〜けど / 〜が = but, although'],
    ],
    ['お前だけは絶対に許さない！', ['だけは: 〜だけは = this one, if nothing else']],
    ['まさか、あいつが犯人だったなんて…', ['なんて: 〜なんて = to think that …! / things like …']],
    [
      '泣いた分だけ、強くなれると信じてた。',
      [
        '分だけ: 〜分だけ / 数だけ = as much as … / as many as …',
        '強くなれる: Potential form = can …, be able to … · 〜くなる / 〜になる = become …, get …',
      ],
    ],
    ['涙の数だけ、空は青くなる。', ['数だけ: 〜分だけ / 数だけ = as much as … / as many as …', '青くなる: 〜くなる / 〜になる = become …, get …']],
    [
      'もう食べられないって言ったじゃん。',
      [
        '食べられない: られる = can … (the same form is also the passive, be …ed)',
        'って: 〜って = (they) say …; as for …',
        'じゃん: Casual じゃないか: points something out (言ったじゃん: I told you!).',
      ],
    ],
    ['風に揺れる花のように、笑っていたい。', ['のように: 〜のように = like …, the way … does', '笑っていたい: 〜ている = is …ing / has … · 〜たい = I want to …']],
    ['私は毎朝コーヒーを飲みます。', []],
  ])('points: %s', async (text, expected) => {
    const [card] = await cardsOf(text);
    expect(card.points.map((p) => p.text)).toEqual(expected);
  });
});

describeIfBuilt('how a sentence ends', () => {
  const breakdown = require('../breakdown');
  const { sentenceCards } = require('../../../utils/sentenceCard');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  const typeOf = async (text) => sentenceCards((await breakdown.breakDownText(text)).pieces)[0].type.label;

  it.each([
    ['ふざけるな。', 'Telling someone not to · plain'],
    ['心配するな。', 'Telling someone not to · plain'],
    ['お前が言うな！', 'Telling someone not to · rough'],
    ['行くなあ。', 'A statement · plain'],
    ['気がするな。', 'A statement · plain'],
    ['かわいいな。', 'A statement · plain'],
    ['よく食べたな。', 'A statement · plain'],
    ['ちょっと待って。', 'A request · casual'],
    ['貸してね。', 'A request · casual'],
    ['気にしないでね。', 'A request · casual'],
    ['雨が降ってて', 'A statement · casual'],
    ['昨日映画を見て…', 'A statement · plain'],
    ['傘を持たないで出かけた。', 'A statement · plain'],
    ['見せてくれ。', 'A command · casual'],
    ['ご遠慮ください。', 'A request · polite'],
    ['手伝ってもらえる？', 'A request · plain'],
    ['彼が手伝ってくれる？', 'A question · plain'],
    ['教えていただけませんか。', 'A request · polite'],
    ['少々お待ちいただけますでしょうか。', 'A request · polite'],
    ['よろしくお願いします。', 'A request · polite'],
    ['お願いがあります。', 'A statement · polite'],
    ['すみませんでした。', 'An apology · polite'],
    ['申し訳ございませんでした。', 'An apology · polite'],
    ['失礼します。', 'A statement · polite'],
    ['ごちそうさまでした。', 'A statement · polite'],
    ['やめとこうかな。', 'Wondering · casual'],
    ['負けるもんか。', 'A strong “no” · plain'],
    ['これは誰のものか。', 'A question · plain'],
    ['よろしいでしょうか。', 'A question · polite'],
  ])('%s', async (text, expected) => {
    expect(await typeOf(text)).toBe(expected);
  });
});

describeIfBuilt('how phrases join', () => {
  const breakdown = require('../breakdown');
  const { sentenceCards } = require('../../../utils/sentenceCard');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  const cardOf = async (text) => sentenceCards((await breakdown.breakDownText(text)).pieces)[0];

  it.each([
    ['雨だと思う。', '雨だと', 'quote: what is said or thought'],
    ['大丈夫と言ってた。', '大丈夫と', 'quote: what is said or thought'],
    ['ボタンを押すと水が出る。', '押すと', 'when / if … (or a quote)'],
    ['仕事が終わり次第連絡します。', '終わり次第', 'as soon as …'],
    ['父は医者で、母は先生です。', '医者で', 'predicate (… is, and)'],
    ['図書館で勉強する。', '図書館で', 'at / by / with'],
    ['犬に噛まれた。', '犬に', 'by (who did it, passive)'],
    ['テーブルに置かれた本。', 'テーブルに', 'to / at / in'],
    ['申し訳ございませんが、お待ちください。', 'ございませんが', 'but …'],
    ['担当者は席を外しております。', '外しております', 'main verb'],
    ['推しが可愛すぎる。', '推しが', 'subject'],
  ])('%s: %s is %s', async (text, phrase, label) => {
    expect((await cardOf(text)).phrases.find((p) => p.text === phrase)?.label).toBe(label);
  });

  it.each([
    ['高評価とチャンネル登録お願いします。', ['高評価と', 'チャンネル登録', 'お願いします']],
    ['百円玉を落とした。', ['百円玉を', '落とした']],
    ['ラーメン屋さんに行った。', ['ラーメン屋さんに', '行った']],
    ['二枚ください。', ['二枚ください']],
  ])('keeps a compound in one phrase: %s', async (text, phrases) => {
    expect((await cardOf(text)).phrases.map((p) => p.text)).toEqual(phrases);
  });

  it.each([
    ['朝は走ることがある。', 'sometimes'],
    ['日本に行ったことがある。', 'experience'],
    ['早ければ早いほどいい。', 'the more'],
  ])('%s says %s', async (text, said) => {
    expect((await cardOf(text)).points.map((p) => p.text).join(' ')).toContain(said);
  });

  it('says nothing about ことがある as experience where it is not', async () => {
    expect((await cardOf('いいことがあった。')).points).toEqual([]);
  });

  it.each([
    ['先生に掃除させられた。', 'Made to (causative passive)'],
    ['駅で三時間も待たされた。', 'Made to (causative passive)'],
    ['知ってるってば。', 'ってば'],
    ['早くしてってば！', 'ってば'],
    ['これは誰のですか。', 'の です'],
  ])('%s has %s', async (text, said) => {
    const { pieces } = await breakdown.breakDownText(text);
    const seen = pieces.map((p) => (p.kind === 'word' ? p.match.steps.join(' ') : p.text)).join(' ');
    expect(seen).toContain(said);
  });
});

describeIfBuilt('set phrases', () => {
  const breakdown = require('../breakdown');
  const { sentenceCards } = require('../../../utils/sentenceCard');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it('are data on the breakdown, by piece, and name the noun’s phrase', async () => {
    const { pieces, setPhrases } = await breakdown.breakDownText('本当に腹が立った。');
    expect(setPhrases).toEqual([expect.objectContaining({ start: 1, end: 3, text: '腹が立つ', meaning: 'got angry' })]);
    expect(sentenceCards(pieces)[0].phrases.find((p) => p.text === '腹が立った').english).toBe('got angry');
  });

  it('are not said of words that only stand together', async () => {
    expect((await breakdown.breakDownText('水を飲む。')).setPhrases).toBeUndefined();
  });

  it('say nothing of もう as "already" before a な that forbids', async () => {
    const { pieces } = await breakdown.breakDownText('もう来るな。');
    expect(pieces[0].match.word.senses[0].glosses[0]).toBe('(not) any more');
  });

  it('read a と after an adverb as how, not "and"', async () => {
    const { pieces } = await breakdown.breakDownText('太陽がさんさんと輝いている。');
    expect(sentenceCards(pieces)[0].phrases.find((p) => p.text === 'さんさんと').label).toBe('adverb (how)');
    const { patternsInLine } = require('../../../utils/grammarPatterns');
    expect(patternsInLine(pieces).map((p) => p.id)).not.toContain('to-and');
    expect(patternsInLine(pieces).map((p) => p.id)).not.toContain('te-form');
  });
});

describe('set phrases, passives and fixed endings', () => {
  const { sentenceCards } = require('../../../utils/sentenceCard');
  const breakdown = require('../breakdown');
  let db;
  let cardsOf;
  beforeAll(() => {
    db = createNodeDatabase();
    mockDb = db;
    cardsOf = async (text) => sentenceCards((await breakdown.breakDownText(text)).pieces);
  });
  const phrasesOf = async (text) => (await cardsOf(text))[0].phrases.map((p) => `${p.text}[${p.label}]`).join(' ');

  it.each([
    ['気にしないで。', '気にしないで[please don’t …]'],
    ['怒らないで、気にしないで。', '怒らないで[please don’t …] 気にしないで[please don’t …]'],
    ['傘を持たないで出かけた。', '傘を[object] 持たないで[verb] 出かけた[main verb]'],
    ['先生に褒められた。', '先生に[by (who did it, passive)] 褒められた[main verb]'],
    ['雨が降るはずなのに。', '雨が降る[describes はず] はずなのに[although …]'],
  ])('%s', async (text, expected) => {
    expect(await phrasesOf(text)).toBe(expected);
  });

  it.each([
    ['負けてたまるか。', 'denial'],
    ['気をつけてね。', 'request'],
  ])('%s is a %s', async (text, kind) => {
    expect((await cardsOf(text))[0].type.kind).toBe(kind);
  });
});

describe('descriptions, regrets and asking leave', () => {
  const { sentenceCards } = require('../../../utils/sentenceCard');
  const breakdown = require('../breakdown');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  const phrasesOf = async (text) => sentenceCards((await breakdown.breakDownText(text)).pieces)[0].phrases.map((p) => `${p.text}[${p.label}]`).join(' ');

  it.each([
    ['背の高い人がいた。', '背の高い[describes 人] 人が[subject] いた[main verb]'],
    ['傘を持ってくればよかった。', '傘を[object] 持ってくればよかった[should have … (regret)]'],
    ['ここに座っても大丈夫ですか。', 'ここに[to / at / in] 座っても[may …? (asking leave)] 大丈夫です[main predicate] か[question]'],
    ['雨が降っても大丈夫です。', '雨が降っても[even if …] 大丈夫です[main predicate]'],
    ['これも持っていきな。', 'これも[also / even] 持っていき[main verb] な[go on, … (casual)]'],
    ['ビール二本ください。', 'ビール[what is counted] 二本ください[please …]'],
  ])('%s', async (text, expected) => {
    expect(await phrasesOf(text)).toBe(expected);
  });
});

describe('the English under a phrase says what it says here', () => {
  const { sentenceCards } = require('../../../utils/sentenceCard');
  const breakdown = require('../breakdown');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  const chips = async (text) => sentenceCards((await breakdown.breakDownText(text)).pieces).flatMap((card) => card.phrases.map((p) => [p.text, p.english]));

  it.each([
    // asked with a て-form, and a て-form that is no request
    ['先生に言って。', '言って', 'say'],
    ['手伝ってくれてありがとう。', '手伝ってくれて', 'for helping me'],
    ['教えていただけますか。', '教えていただけます', 'could you tell'],
    ['飲まない？', '飲まない', 'won’t you drink?'],
    ['寒くない？', '寒くない', 'isn’t it cold?'],
    ['彼は飲まない。', '飲まない', "don't drink"],
    ['寝ればよかった。', '寝ればよかった', 'should have slept'],
    ['雨がやめばいいのに。', 'やめばいいのに', 'wish … would stop'],
    ['もう一回言って。', 'もう一回', 'once more'],
    ['薬を飲み忘れた。', '飲み忘れた', 'forgot to take'],
    ['雨が降り始めた。', '雨が降り始めた', 'started falling'],
    ['私には関係ない。', '関係ない', 'nothing to do with'],
    ['行くことにした。', '行くことにした', 'decided to go'],
    ['見ているだけで楽しい。', '見ているだけで', 'just by seeing'],
    ['五百円玉ある？', '五百円玉', '500-yen coin'],
    ['よろしくお願いします。', 'よろしくお願いします', 'thank you in advance'],
    ['もう帰ろう。', '帰ろう', "let's go home"],
  ])('%s: %s', async (text, phrase, english) => {
    expect((await chips(text)).find(([said]) => said === phrase)?.[1]).toBe(english);
  });
});

describe('the English keeps what turns the meaning', () => {
  const { sentenceCards } = require('../../../utils/sentenceCard');
  const breakdown = require('../breakdown');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  const chips = async (text) => sentenceCards((await breakdown.breakDownText(text)).pieces).flatMap((card) => card.phrases.map((p) => [p.text, p.english]));

  it.each([
    ['それは本じゃなかった。', '本じゃなかった', 'wasn’t (a) book'],
    ['それは本です。', '本です', 'book'],
    ['明日は来なくていい。', '来なくていい', 'don’t have to come'],
    ['聞こえないふりをする。', '聞こえないふりをする', 'pretend not to hear'],
    ['海が見える。', '見える', 'can see'],
    ['若く見える。', '見える', 'look'],
    ['手を貸してくれてありがとう。', '手を貸してくれて', 'for lending me a hand'],
    ['一人で暮らしてる。', '暮らしてる', 'live'],
    ['誰でもできるよ。', '誰でも', 'anyone'],
    ['毎日学校に行っています。', '行っています', 'go'],
    ['彼はもう行っている。', '行っている', 'has gone'],
  ])('%s: %s', async (text, phrase, english) => {
    expect((await chips(text)).find(([said]) => said === phrase)?.[1]).toBe(english);
  });

  it('a な before a comma still forbids, and the verb before it describes nothing', async () => {
    const card = sentenceCards((await breakdown.breakDownText('泣くな、男だろ。')).pieces)[0];
    expect(card.type.kind).toBe('prohibition');
    expect(card.phrases[0].role).not.toBe('describes');
  });
});

describe('な, て and でも by what stands around them', () => {
  const { sentenceCards } = require('../../../utils/sentenceCard');
  const { MUSES, FORBIDS } = require('../../../utils/endings');
  const breakdown = require('../breakdown');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  const read = async (text) => (await breakdown.breakDownText(text)).pieces;
  const word = (pieces, text) => pieces.find((p) => p.text === text);

  it.each([
    ['聞きたいな聞けないよ', MUSES],
    ['聞きたいな、もう一度', MUSES],
    ['聞きたいなと思う', MUSES],
    ['元気だなと思った', MUSES],
    ['寒いな今日は', MUSES],
    ['行くな行くな', FORBIDS],
    ['行くなと言われた', FORBIDS],
    ['泣くな泣かないで', FORBIDS],
  ])('な in %s', async (text, says) => {
    expect(word(await read(text), 'な').ending).toBe(says);
  });

  it.each(['寒いな今日は', '「短気だな」麗華の声だ。'])('%s: what な closes describes nothing after it', async (text) => {
    expect(sentenceCards(await read(text))[0].phrases[0].describes).toBeNull();
  });

  it.each([
    // text, the piece, its word, its first meaning
    ['ついてって', 'ついてって', '付く', 'to follow'],
    ['君についてって', 'ついてって', '付く', 'to follow'],
    ['犬がついてくる', 'ついてくる', '付いてくる', 'to follow'],
    ['授業についていけない', 'ついていけない', 'ついて行く', 'to keep up'],
    ['嘘つくな', 'つく', '吐く', 'to tell (a lie)'],
    ['ため息をついた', 'ついた', '吐く', 'to breathe out'],
    ['これ持ってって。', '持ってって', '持つ', 'to hold'],
    ['そこをのけて', 'のけて', '退ける', 'to put something out of the way'],
    // no てく where someone says it, and nobody follows
    ['待ってって言った', '待って', '待つ', 'to wait'],
    ['持ってって言われた', '持って', '持つ', 'to hold'],
  ])('%s: %s is %s', async (text, piece, dictionary, means) => {
    const found = word(await read(text), piece);
    expect(found?.match.word.word).toBe(dictionary);
    expect(found.match.word.senses[0].glosses.some((g) => g.startsWith(means))).toBe(true);
  });

  it('自信がついてきた is gained, not followed', async () => {
    expect(word(await read('自信がついてきた'), 'ついてきた').match.word.senses[0].glosses[0]).toBe('to be gained');
    expect(word(await read('おまけがついてくる'), 'ついてくる').match.word.senses[0].glosses[0]).toMatch(/^to come with/);
  });

  it.each([
    ['いつも遅刻して！', 'statement'],
    ['また忘れて！', 'statement'],
    ['ゲームばっかりして！', 'statement'],
    ['忘れて！', 'request'],
    ['また電話して！', 'request'],
    ['いつもそばにいて。', 'request'],
  ])('%s is a %s', async (text, kind) => {
    expect(sentenceCards(await read(text))[0].type.kind).toBe(kind);
  });

  it.each([
    ['食べられる', 'can eat / is eaten'],
    ['来られる', 'can come'],
    ['納豆が食べられる', 'can eat'],
  ])('%s: %s', async (text, english) => {
    expect(sentenceCards(await read(text))[0].phrases.at(-1).english).toBe(english);
  });

  it('誰でも is "anyone", and no example of something', async () => {
    const pieces = await read('誰でもできる');
    expect(pieces[0].match.word.senses[0].glosses[0]).toBe('anyone');
    const points = async (text) => sentenceCards(await read(text))[0].points.map((p) => p.pattern);
    expect(await points('誰でもできる')).not.toContain('demo-example');
    expect(await points('お茶でも飲む？')).toContain('demo-example');
  });
});
