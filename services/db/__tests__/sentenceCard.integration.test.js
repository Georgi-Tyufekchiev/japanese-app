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
      'あの[describes] 時[adverb] 嘘を[object] ついて[connector] ごめんなさい[predicate] | An apology · polite',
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
    ['俺をなめるな。', 'なめる', 'verb'],
  ])('labels %s: %s', async (text, phrase, label) => {
    expect(await labelOf(text, phrase)).toBe(label);
  });

  it.each([
    ['こんなとこで何してんの', 'A question · casual'],
    ['何に使うの', 'A question · plain'],
    ['僕らは何を探してたんだろう', 'Wondering · casual'],
    ['近頃はいかがお過ごしでしょうか', 'A question · plain'],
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
