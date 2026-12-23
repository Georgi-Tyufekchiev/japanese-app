/**
 * @jest-environment node
 */
const { applyReviewed, correctLinks, dropParticles, isFormOf, reviewedLinks, settleByEnglish, settleNaru } = require('../linkReview');
const { countCorpus } = require('../sentences');

const word = (id, spelling, reading, glosses, extra = {}) => ({
  id,
  entSeq: Math.floor(id / 100),
  word: spelling,
  reading,
  forms: [...new Set([spelling, reading, ...(extra.forms ?? [])])],
  senses: glosses.map((g) => ({ pos: [], glosses: [].concat(g), misc: [] })),
  common: true,
  usage: 0,
  rank: 1,
  ...extra,
  ...(extra.forms ? { forms: [...new Set([spelling, reading, ...extra.forms])] } : {}),
});

const HOOK = word(163296099, 'かぎ', 'かぎ', ['hook'], { forms: ['鉤'] });
const KEY = word(126049000, '鍵', 'かぎ', ['key', 'lock'], { usage: 122 });
const ARCHAIC = word(213826099, 'なる', 'なる', ['that is in', 'who is called'], { common: false });
const BECOME = word(137561000, '成る', 'なる', ['to become', 'to get'], { conjugation: 'v5r', forms: ['なる'], usage: 1500 });
const SHINE = word(129133000, '差す', 'さす', ['to shine'], { conjugation: 'v5s' });
const STING = word(130647000, '刺す', 'さす', ['to pierce', 'to sting'], { conjugation: 'v5s' });
const HANG = word(120761000, '掛ける', 'かける', ['to hang up', 'to put on'], { conjugation: 'v1' });
const BRIDGE = word(220896099, 'かける', 'かける', ['to build (a bridge)'], { conjugation: 'v1', common: false, forms: ['掛ける', '架ける'] });
const SPICY = word(136585000, '辛い', 'からい', [['spicy', 'hot'], 'salty', 'painful'], { conjugation: 'adj-i' });
const PAINFUL = word(136586000, '辛い', 'つらい', [['painful', 'bitter', 'heart-breaking']], { conjugation: 'adj-i' });
const KATA = word(151692500, '方', 'かた', ['direction', 'way', 'person', 'lady']);
const HOU = word(151693000, '方', 'ほう', [['direction', 'way', 'side'], 'category']);
const CUT = word(138483000, '切る', 'きる', ['to cut'], { conjugation: 'v5r' });
const PRETTY = word(159190000, '綺麗', 'きれい', ['pretty', 'clean'], { conjugation: 'adj-na' });
const NEED = word(154664000, '要る', 'いる', ['to be needed'], { conjugation: 'v5r' });
const ITTAI = word(116451000, '一体', 'いったい', ['what on earth']);
const HOUSE = word(100100000, '家', 'いえ', ['house']);
const PLACE = word(100200000, '掛け声', 'かけごえ', ['shout']);
const WORDS = [HOOK, KEY, ARCHAIC, BECOME, SHINE, STING, HANG, BRIDGE, SPICY, PAINFUL, KATA, HOU, CUT, PRETTY, NEED, ITTAI, HOUSE, PLACE];
const BY_ID = new Map(WORDS.map((w) => [w.id, w]));

const tok = (w, surface, extra = {}) => ({ word: w, surface, ...extra });
const open = (w, surface, headword = w.word) => tok(w, surface, { open: true, headword });
const line = (id, japanese, english, tokens) => ({ id, japanese, english, tokens });
const ids = (l) => l.tokens.map((t) => t.word.id);
const wrong = (sentenceId, wordId, alternativeId, extra = {}) => ({ sentenceId, wordId, verdict: 'wrong', alternativeId, ...extra });
const review = (...records) => reviewedLinks(records);

describe('isFormOf', () => {
  it('knows spellings, readings and the endings of verbs and adjectives', () => {
    expect([isFormOf(STING, '刺される'), isFormOf(HANG, '掛けた'), isFormOf(BECOME, 'なった'), isFormOf(SPICY, '辛くて'), isFormOf(KEY, 'かぎ')]).toEqual([true, true, true, true, true]);
    expect([isFormOf(PRETTY, 'きれ'), isFormOf(ITTAI, 'いった'), isFormOf(STING, '差された'), isFormOf(HANG, '掛け声')]).toEqual([false, false, false, false]);
  });
});

describe('applyReviewed', () => {
  const pairs = [
    [10901877, 'これはわたしの家のかぎです。', 'かぎ', HOOK, KEY],
    [124379, '冬になると息が白くなる。', 'なる', ARCHAIC, BECOME],
    [82637, '蜂に刺されるととても痛い。', '刺される', SHINE, STING],
    [100180, '彼は塀に梯子を掛けた。', '掛けた', BRIDGE, HANG],
  ];
  const controls = [
    [103990, '彼は上着を鉤にかけた。', '鉤', HOOK],
    [75317, '永遠なる平和を祈ろう。', 'なる', ARCHAIC],
    [96690, '彼らは川に橋をかけた。', 'かけた', BRIDGE],
  ];
  const reviewed = review(
    ...pairs.map(([id, , , from, to]) => wrong(id, from.id, to.id)),
    ...controls.map(([id, , , w]) => ({ sentenceId: id, wordId: w.id, verdict: 'variant' })),
  );

  it.each(pairs)('%i takes the reviewed word', (id, japanese, surface, from, to) => {
    const [made] = applyReviewed([line(id, japanese, 'x', [tok(from, surface), tok(HOUSE, '家')])], reviewed, BY_ID);
    expect(made.tokens).toEqual([expect.objectContaining({ word: to, surface }), tok(HOUSE, '家')]);
    expect([made.id, made.japanese]).toEqual([id, japanese]);
  });

  it.each(controls)('%i keeps its word', (id, japanese, surface, w) => {
    const input = line(id, japanese, 'x', [tok(w, surface)]);
    expect(applyReviewed([input], reviewed, BY_ID)).toEqual([input]);
  });

  it('leaves a pair of another sentence and an unresolved one alone, and does not change the lines given', () => {
    const input = [line(1, 'かぎだ。', 'x', [tok(HOOK, 'かぎ')]), line(2, 'かぎだ。', 'x', [tok(HOOK, 'かぎ')])];
    const made = applyReviewed(input, review(wrong(2, HOOK.id, KEY.id), { sentenceId: 1, wordId: HOOK.id, verdict: 'unresolved' }), BY_ID);
    expect(made.map(ids)).toEqual([[HOOK.id], [KEY.id]]);
    expect(input.map(ids)).toEqual([[HOOK.id], [HOOK.id]]);
  });

  it('drops just the link when there is no alternative, or the dictionary lacks it', () => {
    const input = line(3, 'かぎの家。', 'x', [tok(HOOK, 'かぎ'), tok(HOUSE, '家')]);
    for (const alternative of [null, 999999999]) {
      const [made] = applyReviewed([input], review(wrong(3, HOOK.id, alternative)), BY_ID);
      expect(made.tokens).toEqual([tok(HOUSE, '家')]);
      expect(made.japanese).toBe(input.japanese);
    }
  });

  it('grows a part of a word to the form of the alternative that stands there, or drops it', () => {
    const [bath] = applyReviewed([line(4, 'お風呂はきれいですか。', 'x', [tok(CUT, 'きれ')])], review(wrong(4, CUT.id, PRETTY.id)), BY_ID);
    expect(bath.tokens).toEqual([expect.objectContaining({ word: PRETTY, surface: 'きれい' })]);
    const [eye] = applyReviewed([line(5, '君はいったいどこを？', 'x', [tok(NEED, 'いった')])], review(wrong(5, NEED.id, ITTAI.id)), BY_ID);
    expect(eye.tokens).toEqual([expect.objectContaining({ word: ITTAI, surface: 'いったい' })]);
    const [gone] = applyReviewed([line(6, 'うまくいった。', 'x', [tok(NEED, 'いった')])], review(wrong(6, NEED.id, ITTAI.id)), BY_ID);
    expect(gone.tokens).toEqual([]);
  });

  it('drops a link whose surface is not a form of the alternative', () => {
    const [made] = applyReviewed([line(7, '差された。', 'x', [tok(SHINE, '差された')])], review(wrong(7, SHINE.id, STING.id)), BY_ID);
    expect(made.tokens).toEqual([]);
  });
});

describe('settleByEnglish', () => {
  const settle = (l, byId = BY_ID) => ids(settleByEnglish(l, byId));

  it('takes the only listed word the English supports', () => {
    expect(settle(line(1, '家のかぎ。', 'My house key.', [open(HOOK, 'かぎ')]))).toEqual([KEY.id]);
    expect(settle(line(2, 'かぎに掛けた。', 'He hung it on a hook.', [open(KEY, 'かぎ', 'かぎ')]))).toEqual([HOOK.id]);
    expect(settle(line(3, '白くなる。', 'It becomes white.', [open(ARCHAIC, 'なる')]))).toEqual([BECOME.id]);
    expect(settle(line(4, '辛いカレー。', 'Hot curry.', [open(PAINFUL, '辛い')]))).toEqual([SPICY.id]);
    expect(settle(line(5, '辛い別れ。', 'A heart-breaking goodbye.', [open(SPICY, '辛い')]))).toEqual([PAINFUL.id]);
  });

  it('keeps the word when no word or several are supported, or only by a gloss they share', () => {
    expect(settle(line(1, '辛い思い。', 'He is suffering.', [open(SPICY, '辛い')]))).toEqual([SPICY.id]);
    expect(settle(line(2, '辛いのは辛い。', 'Spicy food is heart-breaking.', [open(SPICY, '辛い')]))).toEqual([SPICY.id]);
    expect(settle(line(3, '辛い。', 'It is painful.', [open(SPICY, '辛い')]))).toEqual([SPICY.id]);
  });

  it('never takes the literary なる for a "see" or a "called"', () => {
    const archaic = word(ARCHAIC.id, 'なる', 'なる', ['who is called', 'I see'], { common: false });
    const byId = new Map([...BY_ID, [archaic.id, archaic]]);
    expect(settle(line(1, 'なるようになる。', 'We will see what is called for.', [open(BECOME, 'なる')]), byId)).toEqual([BECOME.id]);
  });

  // Sentences of the shape the general matcher got wrong: none of these spellings is on the list.
  it.each([
    ['港', ['harbour'], ['port'], '横浜港まで歩いた。', 'We walked to the port.'],
    ['作り', ['making'], ['construction'], '船の模型作りが好きだ。', 'I like model construction.'],
    ['品', ['elegance'], ['article', 'brand'], '極上品をもらった。', 'I got a fine brand.'],
    ['寒気', ['cold air'], ['chill'], '寒気を防ぐ服だ。', 'It keeps off the chill.'],
    ['何', ['what'], ['how many'], '何と言えばいいの。', 'How many ways can I say it?'],
    ['月日', ['time'], ['date'], '月日が過ぎた。', 'The date went by.'],
    ['日', ['day'], ['Sunday'], 'その日は日曜だった。', 'It was Sunday.'],
    ['人事', ['human affairs'], ["other people's problem"], '人事を改革する。', 'We reform the problem.'],
    ['中', ['inside'], ['throughout'], '雨の中を待った。', 'I waited throughout the rain.'],
    ['気味', ['tending to'], ['sensation'], '少し疲れ気味だ。', 'I have a tired sensation.'],
    ['方', ['way'], ['comparison'], '高い方をください。', 'The comparison one, please.'],
  ])('leaves %s alone', (spelling, mine, theirs, japanese, english) => {
    const current = word(300000000, spelling, 'あ', mine);
    const other = word(300000100, spelling, 'い', theirs);
    const byId = new Map([current, other].map((w) => [w.id, w]));
    expect(settle(line(1, japanese, english, [open(current, spelling)]), byId)).toEqual([current.id]);
  });

  it('never settles a word that is part of a compound written in kanji', () => {
    const sum = word(120750000, '額', 'がく', ['sum']);
    const brow = word(120751000, '額', 'ひたい', ['forehead']);
    const byId = new Map([sum, brow].map((w) => [w.id, w]));
    const run = (japanese) => settle(line(1, japanese, 'His forehead.', [open(sum, '額')]), byId);
    expect(run('彼の額。')).toEqual([brow.id]);
    expect(run('金額を見た。')).toEqual([sum.id]);
    expect(run('額面を見た。')).toEqual([sum.id]);
  });

  it('only chooses a word the surface is a form of', () => {
    expect(settle(line(1, 'つらい。', 'It is spicy.', [open(PAINFUL, 'つらい', '辛い')]))).toEqual([PAINFUL.id]);
  });

  it('never touches a token that names its reading or entry, a word that is not listed, or one never linked', () => {
    expect(settle(line(1, '辛い。', 'Hot curry.', [tok(PAINFUL, '辛い')]))).toEqual([PAINFUL.id]);
    const stranger = word(999000000, '辛い', 'かれい', ['dry']);
    expect(settle(line(2, '辛い。', 'Hot curry.', [open(stranger, '辛い')]))).toEqual([stranger.id]);
    const unlinked = line(3, '辛い。', 'Hot.', [{ word: null, surface: '辛い', open: true, headword: '辛い' }]);
    expect(settleByEnglish(unlinked, BY_ID)).toEqual(unlinked);
  });

  it('is marked by countCorpus only for a token with neither reading nor entry', () => {
    const corpus = 'A: 辛いカレー。\tHot curry.#ID=1_1\nB: 辛い 辛い(つらい) 辛い(#1365860)\n';
    const { lines } = countCorpus(corpus, [PAINFUL, SPICY]);
    expect(lines[0].tokens.map((t) => [t.open ?? false, t.headword])).toEqual([
      [true, '辛い'],
      [false, undefined],
      [false, undefined],
    ]);
  });

  it('lets the reviewed list have the last word, also over its own change', () => {
    const lines = [line(9, '辛いカレー。', 'Hot curry.', [open(PAINFUL, '辛い')])];
    const settled = lines.map((l) => settleByEnglish(l, BY_ID));
    expect(applyReviewed(settled, review({ sentenceId: 9, wordId: PAINFUL.id, verdict: 'variant' }), BY_ID).map(ids)).toEqual([[PAINFUL.id]]);
    expect(applyReviewed(settled, review(wrong(9, PAINFUL.id, null)), BY_ID).map(ids)).toEqual([[]]);
  });
});

describe('settleNaru', () => {
  const run = (japanese, surface = 'なる') => ids(settleNaru(line(1, japanese, 'x', [tok(ARCHAIC, surface)]), BY_ID));

  it.each([
    [122806, '日本では十八歳になると車を運転できます。'],
    [147634, '春になると畑をほりかえして種をまきます。'],
    [235568, '２１世紀がどのようになるか想像できますか。'],
  ])('%i after に is to become', (_, japanese) => {
    expect(run(japanese)).toEqual([BECOME.id]);
  });

  it('takes と and く, and the other forms', () => {
    expect([run('春となる。'), run('白くなる。'), run('春になった。', 'なった'), run('春になります。', 'なり')]).toEqual([[BECOME.id], [BECOME.id], [BECOME.id], [BECOME.id]]);
  });

  it.each([
    [75201, 'いかにも敬虔なるクリスチャンが送る、礼節重き言葉です。'],
    [75317, '完璧な平和を。 永遠なる平和を祈ろう。'],
    [148640, '手は我々の内なる感情を明らかに映し出す。'],
    [202981, 'ちまたではインターネットなるものがはやっています。'],
    [76944, '前回「左右」後日談なる駄文をお送りしました。'],
  ])('%i keeps the literary なる', (_, japanese) => {
    expect(run(japanese)).toEqual([ARCHAIC.id]);
  });

  it('leaves another word alone', () => {
    expect(ids(settleNaru(line(1, 'になる。', 'x', [tok(HOUSE, 'なる')]), BY_ID))).toEqual([HOUSE.id]);
  });
});

describe('dropParticles', () => {
  const DEWA = word(100845099, 'では', 'では', ['well then']);
  const JAA = word(100590099, 'じゃあ', 'じゃあ', ['well then'], { forms: ['じゃ'] });
  const DEMO = word(100846099, 'でも', 'でも', ['but']);
  const run = (japanese, w, surface) => ids(dropParticles(line(1, japanese, 'x', [tok(w, surface), tok(HOUSE, '家')])));

  it.each([
    ['日本では家です。', DEWA, 'では'],
    ['君じゃないよ家。', JAA, 'じゃ'],
  ])('%s is で + は', (japanese, w, surface) => {
    expect(run(japanese, w, surface)).toEqual([HOUSE.id]);
  });

  it.each([
    ['では、家へ。', DEWA, 'では'],
    ['そう。では家へ。', DEWA, 'では'],
    ['「じゃ、家で」', JAA, 'じゃ'],
    ['さて じゃ家へ', JAA, 'じゃ'],
    ['家でもいい。', DEMO, 'でも'],
  ])('%s keeps it', (japanese, w, surface) => {
    expect(run(japanese, w, surface)).toEqual([w.id, HOUSE.id]);
  });
});

describe('correctLinks', () => {
  const corpus =
    'A: 家のかぎだ。\tIt is the house key.#ID=1_11\nB: 家(いえ) かぎ\n' +
    'A: かぎを掛けた。\tI hung it on the hook.#ID=2_12\nB: かぎ 掛ける{掛けた}\n';
  const run = () => {
    const counted = countCorpus(corpus, WORDS);
    const before = JSON.stringify([...counted.usage, ...counted.kanaUsage, ...counted.bigrams]);
    const made = correctLinks(counted.lines, { words: WORDS, reviewed: review(wrong(12, HOOK.id, null)) });
    return { counted, before, made };
  };

  it('runs the three steps, leaves usage and word pairs as they were and is the same every time', () => {
    const { counted, before, made } = run();
    expect(made.lines.map(ids)).toEqual([[HOUSE.id, KEY.id], [HANG.id]]);
    expect(made.counts).toEqual({ naru: 0, english: 1, particles: 0, replaced: 0, dropped: 1 });
    expect(JSON.stringify([...counted.usage, ...counted.kanaUsage, ...counted.bigrams])).toBe(before);
    expect(counted.lines[0].tokens[1].word).toBe(HOOK);
    expect(run().made.lines).toEqual(made.lines);
  });
});
