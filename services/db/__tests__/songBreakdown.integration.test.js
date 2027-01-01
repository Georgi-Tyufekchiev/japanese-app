/**
 * What the breakdown of a song line says (docs/songs.md 11.10): the words the dictionary has, how the phrases belong
 * together. Invented lines, never real lyrics. Against the built dict.db.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('../../lrclib', () => ({ ...jest.requireActual('../../lrclib'), getSongLyrics: jest.fn() }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('a song line broken down', () => {
  const { getSongLyrics } = require('../../lrclib');
  const songImport = require('../songImport');
  const { withFittingGlosses } = require('../songGlosses');
  const { lineBreakdown } = require('../../../utils/lineBreakdown');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  let next = 0;
  const piecesOf = async (text, english) => {
    getSongLyrics.mockResolvedValue({ id: ++next, title: 'Invented', artist: 'Nobody', durationSec: 60, synced: `[00:01.00]${text}`, plain: null });
    const song = await songImport.loadReelSong(await songImport.importSong(next, new Date(2026, 11, 22)));
    const [fitted] = await withFittingGlosses([song], () => (english ? { 0: english } : undefined));
    return fitted.lines[0].pieces;
  };
  const words = async (text) => (await piecesOf(text)).filter((p) => p.kind !== 'punct').map((p) => p.surface);
  const plain = (bits) => bits.map((b) => (b.glue ? `[${b.text}]` : b.text)).join(' ');
  /** Each phrase: its text, its English ([words] the grammar says) and its labels. */
  const down = async (text, english = '') =>
    lineBreakdown(await piecesOf(text, english), english || null).map((b) => [b.text, plain(b.english), b.tags.map((g) => `${g.text} ${g.says}`).join(' · ')]);
  const said = async (text, english) => (await down(text, english)).map((b) => b[1]);

  // Every line here is a kind of mistake found by reading all the learner's real lines (24 Dec 2026).
  it.each([
    // one ending or one word, however many pieces it is
    ['無理しなくていいよ', [["無理しなくていいよ", "[don't have to] work too hard", "なくていい don't have to · よ emphasis"]]],
    ['ここで決めていいよ', [['ここで', '[here]', 'で where'], ['決めていいよ', '[may] decide', 'ていい may · よ emphasis']]],
    ['泳げなくていいよ', [['泳げなくていいよ', "[it's fine if] [can't] swim", '〜える can · なくていい fine without · よ emphasis']]],
    ['声を出そうとすれば', [['声を出そうとすれば', '[if] [try] to speak', '〜ようとする try to · ば if']]],
    ['手紙を待ち続けた', [['手紙を', 'letter', 'を object'], ['待ち続けた', '[kept] waiting', '続ける keeps on · た past']]],
    ['二人で助け合う', [['二人で', '[the two together]', 'で how'], ['助け合う', 'help [each other]', '']]],
    ['残るのは涙しかない', [['残るのは', 'remain', 'の makes a noun · は topic'], ['涙しかない', '[nothing but] tear', 'しかない nothing but']]],
    ['電話越しの声', [['電話越しの声', 'over the phone voice', 'の of']]],
    ['身体中で歌う', [['身体中で', 'all over the body', 'で at / with'], ['歌う', 'sing', '']]],
    ['一人じゃなくて', [['一人じゃなくて', '[not] alone [and]', 'じゃない is not · て and']]],
    // set phrases, never word by word
    ['気を許して', [['気を許して', "let one's guard down [and]", 'て and']]],
    ['気が向けば', [['気が向けば', '[if] feel like it', 'ば if']]],
    ['君と目が合えば', [['君と', '[with] you', 'と with whom'], ['目が合えば', '[if] make eye contact', 'ば if']]],
    ['待ちに待った夏', [['待ちに待った', 'long-awaited', ''], ['夏', 'summer', '']]],
    // って after a past is "even if" here, a quote there
    ['笑われたって平気', [['笑われたって', '[even if] [is] laughed at', '〜れる is done to · たって even if'], ['平気', expect.any(String), '']]],
    // the same word said two ways
    ['そう思う', [['そう', 'in that way', ''], ['思う', 'think', '']]],
    ['さぁ、歌おう', [['さぁ', 'come on', ''], ['歌おう', "[let's] sing", "〜よう let's / I'll"]]],
    ['木が育つ', [['木が', 'tree', 'が subject'], ['育つ', 'grow', '']]],
    ['そう、君なら', [['そう', "that's right", ''], ['君なら', '[if] you', 'なら if']]],
    ['だって夏だもん', [['だって', '[after all]', ''], ['夏だもん', '[it is] summer', 'だ is · もん because']]],
    ['君のことを考える', [['君のことを', '[about] you', 'のこと about · を object'], ['考える', 'think', '']]],
    ['駅まで走る', [['駅まで', '[all the way to] train station', 'まで how far'], ['走る', 'run', '']]],
    ['朝まで走る', [['朝まで', '[until] morning', 'まで until when'], ['走る', 'run', '']]],
    ['誰よりも輝く', [['誰よりも', '[more than] anyone', 'よりも than'], ['輝く', 'shine', '']]],
    ['空を見て', [['空を', 'sky', 'を object'], ['見て', 'look [and]', 'て and']]],
    ['会えたらいいのに', [['会えたら', '[if] [can] meet', '〜える can · たら if / when'], ['いいのに', 'it would be nice', 'のに I wish']]],
    ['浮いては沈む', [['浮いては', 'float [and]', 'ては again and again'], ['沈む', 'sink', '']]],
    ['名前を忘れてはないよ', [['名前を', 'name', 'を object'], ['忘れてはないよ', "[didn't] forget", 'てはない not · よ emphasis']]],
    ['輝くために', [['輝く', 'shine', ''], ['ために', '[in order to]', 'ために in order to']]],
    // の in front of a verb or ない is the subject
    ['意味のない', [['意味の', 'meaning', 'の subject'], ['ない', "isn't there", '']]],
    ['窓を開けて歌えばいい朝', [['窓を', 'window', 'を object'], ['開けて', 'open [and]', 'て and'], ['歌えば', '[if] sing', 'ば if'], ['いい', 'good', ''], ['朝', 'morning', '']]],
  ])('%s', async (text, rows) => {
    expect(await down(text)).toEqual(rows);
  });

  it('a first-time cue names an ending only where the word says just that (docs/songs.md 13.10)', async () => {
    const { plainEnding } = require('../../../utils/reelsCues');
    const cue = async (text) => plainEnding(lineBreakdown(await piecesOf(text)), 50)?.name ?? null;
    expect(await cue('海に行きたい')).toBe('〜たい');
    expect(await cue('歌を聴いている')).toBe('〜ている');
    expect(await cue('何も言わない')).toBe('ない');
    expect(await cue('雨が降っている')).toBe('〜ている');
    for (const other of ['今日は寒くない', '父に似ている', '誰にも譲れない', '海に行きたくて', '猫がいない']) expect([other, await cue(other)]).toEqual([other, null]);
  });

  it('says every phrase the same way: the phrase, its English, a label for each particle and ending', async () => {
    expect(await down('夜空に浮かんだ舟', 'A boat that floated in the night sky')).toEqual([
      ['夜空に', '[in the] night sky', 'に where'],
      ['浮かんだ', 'floated', 'た past'],
      ['舟', 'boat', ''],
    ]);
    expect(await down('君の横顔が忘れられなくて')).toEqual([
      ['君の横顔が', '[your] profile', 'の of · が subject'],
      ['忘れられなくて', "[can't] forget [and]", '〜られる can · ない not · て and'],
    ]);
    expect(await down('窓を開ける', 'Open the window')).toEqual([
      ['窓を', 'window', 'を object'],
      ['開ける', 'open', ''],
    ]);
  });

  it('joins at most two nouns: a third stands on its own row', async () => {
    expect(await down('心の奥の静かな声')).toEqual([
      ['心の奥の', '[deep inside] the heart', 'の of'],
      ['静かな声', 'quiet voice', ''],
    ]);
  });

  it('決して has its "not" named, and は is a label, not "as for"', async () => {
    expect(await down('決して僕は忘れない')).toEqual([
      ['決して', 'never', '… ない with not'],
      ['僕は', 'I', 'は topic'],
      ['忘れない', "[don't] forget", 'ない not'],
    ]);
  });

  it('an English word is the noun of what stands before it', async () => {
    expect(await said('冷たいcoffeeも')).toEqual(['cold coffee [too]']);
  });

  it('says what an ending adds in words a beginner can read', async () => {
    const one = async (text) => (await down(text)).at(-1).slice(1);
    expect(await one('好きになった')).toEqual(['[came to] like', '〜になる become · た past']);
    expect(await one('消えていく')).toEqual(['[go on] disappearing', 'ていく goes on']);
    expect(await one('泣きそうになる')).toEqual(['[about to] cry', 'そう looks like · 〜になる become']);
    expect(await one('泣いてばかり')).toEqual(['[do nothing but] cry', 'ばかり nothing but']);
    expect(await one('溢れるほど')).toEqual(['[so much that] overflow', 'ほど so much that']);
    expect(await one('窓が開いたみたい')).toEqual([expect.stringMatching(/ \[it seems\]$/), 'た past · みたい seems like']);
    expect(await one('教えてよ')).toEqual(['[please] tell', 'て please · よ emphasis']);
    expect(await one('素直でいたい')).toEqual([expect.stringMatching(/^\[want to\]/), expect.stringContaining('たい want to')]);
    expect(await one('投げちゃえ')).toEqual(['[just] throw!', 'ちゃう end up · 〜え / 〜ろ do it']);
    expect(await one('完璧じゃなきゃ')).toEqual(['[must be] perfect', 'じゃなきゃ must be']);
    expect(await one('幸せだった')).toEqual(['[was] happy', 'た past']);
    expect((await down('優しく歌う'))[0].slice(1)).toEqual(['tenderly', 'く how']);
    expect((await down('自由に踊る'))[0].slice(1)).toEqual(['freely', 'に how']);
    expect((await said('歩くこの静かな道'))[1]).toBe('this quiet road');
  });

  it('a question word before でも or ても is "no matter", and でも after a noun is "even"', async () => {
    expect(await down('どんな僕でも')).toEqual([['どんな僕でも', '[no matter what] kind of me', 'でも no matter what']]);
    expect(await said('どんな朝も')).toEqual(['[no matter what] morning']);
    expect((await said('いつだって歌う'))[0]).toBe('[no matter when]');
    expect((await said('どこにいても見える')).slice(0, 2)).toEqual(['[no matter where]', 'is']);
    expect((await said('何が起きても離さない'))[0]).toBe('[no matter what]');
    expect((await said('何度転んでも立つ'))[0]).toBe('[no matter how many times]');
    expect((await said('何してるの？泣いても')).at(-1)).toBe('[even if] cry');
    expect((await said('泣いたって走る'))[0]).toBe('[even if] cry');
    expect(await said('この町でも', 'Even in this town')).toEqual(['[even in] this town']);
    expect((await said('会えない時でも')).at(-1)).toBe('[even] when');
    expect((await said('お茶でも飲もう'))[0]).toBe('tea [or something]');
    expect((await said('誰もいない'))[0]).toBe('anyone');
    expect((await said('涙さえも消えた'))[0]).toBe('[even] tear');
    expect(await said('優しい君も')).toEqual(['tender you [too]']);
  });

  it('する is not always "do"', async () => {
    expect(await said('猫の形をしている')).toEqual(['shape [of] cat', 'have']);
    expect((await said('青い目をした猫')).slice(0, 2)).toEqual(['blue eyes', 'have']);
    expect(await down('歌にする')).toEqual([['歌に', 'song', 'に becomes'], ['する', 'make it', '']]);
    expect((await said('寂しくしないで')).at(-1)).toBe("[don't] make");
    expect(await said('いい匂いがする')).toEqual(['good', 'smell']);
    expect((await said('口にする'))[0]).toBe('say');
    expect((await said('恋をしてた'))[0]).toBe('was in love');
    expect((await said('気にしないで'))[0]).toBe("[don't] mind");
    expect((await said('宿題をしている')).at(-1)).toBe('[is] doing');
  });

  it('says A の B in one piece, as English has it', async () => {
    expect((await down('心の奥で眠る'))[0]).toEqual(['心の奥で', '[deep inside] the heart', 'の of · で where']);
    const first = async (text) => (await said(text))[0];
    expect(await first('時計の針')).toBe('hand [of] clock');
    expect(await first('君の前で踊る')).toBe('[in front of] you');
    expect(await first('光の中へ')).toBe('[into] the light');
    expect(await first('今日の気持ち')).toBe("today's feeling");
    expect(await first('その日のこと')).toBe('[about] that day');
    expect(await first('本当の僕')).toBe('real me');
    expect(await first('僕のために')).toBe('[for] me');
  });

  it('every phrase leads on to the one it belongs to, down to the verb', async () => {
    const chain = async (text) => lineBreakdown(await piecesOf(text)).map((b) => [b.text, b.to]);
    expect(await chain('僕は夜空に浮かぶ舟を見た')).toEqual([['僕は', 4], ['夜空に', 2], ['浮かぶ', 3], ['舟を', 4], ['見た', null]]);
    expect(await chain('窓を開けて歌う')).toEqual([['窓を', 1], ['開けて', 2], ['歌う', null]]);
    // 決して belongs to the verb with the "not"
    expect((await chain('決して僕は夜空に浮かぶ舟を忘れない'))[0]).toEqual(['決して', 5]);
    // って closes what is said: the topic in it does not reach the verb after it.
    expect((await chain('冬は夢って星が光る'))[0]).toEqual(['冬は', null]);
    expect(await chain('雨、風')).toEqual([['雨', null], ['風', null]]);
  });

  it('a particle has the one meaning it has here, or none is claimed', async () => {
    const first = async (text) => (await down(text))[0].slice(1);
    expect(await first('手で隠す')).toEqual(['[with] hand', 'で how']);
    expect(await first('猫になる')).toEqual(['cat', 'に becomes']);
    expect(await first('君に会う')).toEqual(['you', 'に whom']);
    expect(await first('ここにいる')).toEqual(['[here]', 'に where']);
    expect(await first('夜に歌う')).toEqual(['[at] night', 'に when']);
    expect(await first('昨日と違う')).toEqual(['[from] yesterday', 'と from']);
    expect(await first('雨と風')).toEqual(['rain [and]', 'と and']);
    expect(await first('友達に救われた')).toEqual(['[by] friend', 'に by whom']);
    expect((await first('噂に悩む'))[0]).toBe('rumour');
  });

  it('時 and せい after a verb are "when" and "because"', async () => {
    expect((await down('星が光った時は')).slice(1)).toEqual([['光った', 'shone', 'た past'], ['時は', '[when]', '時 when · は topic']]);
    expect((await said('夢を見たせい')).at(-1)).toBe('[because]');
  });

  it('a meaning another word of the line has said is not taken twice', async () => {
    const pieces = await piecesOf('心の奥', 'The bottom of our hearts');
    expect(pieces.find((p) => p.surface === '奥').gloss).toMatch(/^depths/);
  });

  it('never loses a "not"', async () => {
    expect(await said('心配しないで')).toEqual(["[don't] worry"]);
    expect(await said('夏じゃないから')).toEqual(['[because] [not] summer']);
    expect(await said('夢じゃなかった')).toEqual(["[wasn't] dream"]);
    expect(await down('地図は必要ない')).toEqual([['地図は', 'map', 'は topic'], ['必要ない', '[not] necessary', 'ない none']]);
    expect((await said('名前のない町'))[1]).toBe("isn't there");
  });

  it('says ように, まま, だけ and よりも in the English', async () => {
    expect(await said('忘れないように')).toEqual(["[so that] [don't] forget"]);
    expect(await said('囁くように')).toEqual(['[as if] whisper']);
    expect(await said('秘めたまま')).toEqual(['[still] hid']);
    expect(await said('強さだけじゃない')).toEqual(['[not] [only] strength']);
    expect((await said('誰よりも光る'))[0]).toBe('[more than] anyone');
    expect(await said('ひとりじゃない')).toEqual(['[not] alone']);
  });

  it('says a state as a state, and a noun with する as a verb', async () => {
    expect(await said('分かっている')).toEqual(['understand']);
    expect(await said('分かってきた')).toEqual(['[came to] understand']);
    expect(await said('想像した')).toEqual(['imagined']);
  });

  it('じゃない after a verb asks to agree', async () => {
    expect((await down('癖があるじゃない')).at(-1).slice(1)).toEqual(['is there [right?]', 'じゃない right?']);
  });

  it('says a set phrase as one: 勇気を手に入れる is to obtain courage', async () => {
    expect(await down('勇気を手に入れる', 'Get courage')).toEqual([
      ['勇気を', 'courage', 'を object'],
      ['手に入れる', 'obtain', ''],
    ]);
  });

  it('keeps a word whole that the breakdown cuts in two', async () => {
    expect(await words('森へと踏み出そう')).toEqual(['森', 'へ', 'と', '踏み出そう']);
    expect(await words('振りむく人')).toEqual(['振りむく', '人']);
    expect(await words('何度も名前を呼ぶ')).toEqual(['何度も', '名前', 'を', '呼ぶ']);
    expect(await words('夏じゃないから')).toEqual(['夏', 'じゃない', 'から']);
    expect(await words('地図は必要ない')).toEqual(['地図', 'は', '必要', 'ない']);
    expect(await words('雨のあとは晴れ')).toEqual(['雨', 'の', 'あと', 'は', '晴れ']);
    expect(await words('ちょっとコワい')).toEqual(['ちょっと', 'コワい']);
    expect(await words('おんなじ道')).toEqual(['おんなじ', '道']);
  });

  it('reads a word as it is sung, and takes the meaning the translation has', async () => {
    const reading = async (text, surface) => (await piecesOf(text)).find((p) => p.surface === surface)?.reading;
    expect(await reading('この風に乗って', '風')).toBe('かぜ');
    const [phone] = await piecesOf('携帯が鳴る', 'My phone rings');
    expect(phone.gloss).toMatch(/phone/);
    const boat = (await piecesOf('夜空に浮かんだ舟', 'A boat that floated in the night sky')).at(-1);
    expect(boat.gloss).toMatch(/^boat/);
  });

  // Each pair is a way a real line went wrong: another word, or another of the word's meanings.
  const pieceOf = async (text, surface) => (await piecesOf(text)).find((p) => p.surface === surface) ?? null;
  it.each([
    ['友達に嘘をついた', 'ついた', 'to tell (a lie)'],
    ['駅に着いた', '着いた', 'to arrive'],
    ['涙を流す夜', '流す', 'to shed'],
    ['川に流す', '流す', 'to drain'],
    ['空に手を伸ばす', '伸ばす', 'to reach out'],
    ['髪を伸ばす', '伸ばす', 'to grow long'],
    ['小鳥が歌い出す', '出す', 'to start'],
    ['箱から出す', '出す', 'to take out'],
    ['最後まで走り切る', '切る', 'to finish'],
    ['紙を切る', '切る', 'to cut'],
    ['もう帰れない', 'もう', '(not) any more'],
    ['もう一度歌う', 'もう', 'more; another'],
    ['もう春だ', 'もう', 'already'],
    ['鳥が逃げないように', 'ように', 'so that'],
    ['鳥のように', 'のように', 'like'],
    ['時計を止めて', '止めて', 'to stop'],
    ['花火が弾ける', '弾ける', 'to burst open'],
    ['手紙を届ける', '届ける', 'to deliver'],
    ['照れる君', '照れる', 'to be shy'],
    ['夢を叶える', '叶える', 'to grant'],
    ['会うたび笑う', 'たび', 'each time'],
    ['雨が降る前に', '前', 'before; earlier'],
    ['店の前', '前', 'in front (of)'],
    ['ねえ 起きて', 'ねえ', 'hey'],
    ['ここまで来れた', '来れた', 'to come'],
  ])('%s: %s is "%s"', async (text, surface, meaning) => {
    expect((await pieceOf(text, surface))?.gloss?.startsWith(meaning) || [text, await piecesOf(text)]).toBe(true);
  });

  // Meanings that stood wrong under a line of the learner's songs, each with the line where the other is right.
  it.each([
    ['どうして泣くの', 'どうして', 'why'],
    ['急に雪が降った', '急に', 'suddenly'],
    ['独りで帰る', '独り', 'by oneself'],
    ['ひとりが寂しい', 'ひとり', 'alone'],
    ['一人歌ってる', '一人', 'alone'],
    ['友達の一人です', '一人', 'one person'],
    ['誰一人知らない', '一人', 'one person'],
    ['子供が一人いる', '一人', 'one person'],
    ['何が起きても平気', '起きても', 'to occur'],
    ['朝早く起きて', '起きて', 'to get up'],
    ['転ばないよう歩く', 'よう', 'so that'],
    ['私らしい服', 'らしい', 'typical of'],
    ['雪が降るらしい', 'らしい', 'seeming'],
    ['彼は少年らしい', 'らしい', 'seeming'],
    ['他の道を行く', '他', 'another'],
    ['笑わないでほしい', 'ほしい', 'I want'],
    ['靴がほしい', 'ほしい', 'wanting'],
    ['静かじゃなきゃ', 'なきゃ', 'have to'],
    ['静かじゃなきゃ眠れない', 'なきゃ', 'if not'],
    ['悩みを抱え込んで', '抱え込んで', 'to take upon oneself'],
    ['膝を抱え込んで', '抱え込んで', 'to hold'],
    ['熱い想い', '熱い', 'passionate'],
    ['熱いお茶', '熱い', 'hot'],
    ['道が楽だ', '楽だ', 'easy'],
    ['気が楽だ', '楽だ', 'comfort'],
    ['無理しないで', '無理しない', 'to work too hard'],
    ['無理しないで', 'で', "don't"],
    ['見ないで歩く', 'で', "don't"],
    ['ここで待つ', 'で', 'at'],
    ['二人だけで', 'で', 'at'],
    ['もう無理だ', '無理だ', 'impossible'],
    ['無理はない', '無理', 'unreasonable'],
    ['母によく似た', 'よく', 'closely'],
    ['よく似合う靴', 'よく', 'well'],
    ['悩んでる暇ない', '暇', 'time (it takes'],
    ['うちの犬', 'うち', 'our'],
    ['気づかないフリ', 'フリ', 'pretence'],
    ['自然な声', '自然な', 'natural'],
    ['自然が好き', '自然', 'nature'],
    ['憂鬱な朝', '憂鬱な', 'gloomy'],
    ['限界を超えて', '超えて', 'to go beyond'],
    ['山を越えて', '越えて', 'to cross over'],
    ['君が流した涙', '流した', 'to shed'],
    ['約束が また出ない', '出ない', 'to leave'],
    ['声が また出ない', '出ない', 'to appear'],
    ['ジリジリ 焦がす砂', 'ジリジリ', 'scorchingly'],
    ['ゴールを目指す', 'ゴール', 'goal; objective'],
    ['ゴールを決める', 'ゴール', 'goal (in soccer'],
    ['君のせいだ', 'せい', 'fault'],
    ['不思議な森', '不思議な', 'strange'],
    ['必ず戻る', '必ず', 'certainly'],
    ['衝動を抑えて', '抑えて', 'to control'],
    ['表と裏', '表', 'front'],
    ['表と裏', '裏', 'back'],
  ])('means what the line says: %s, %s is "%s"', async (text, surface, meaning) => {
    expect((await pieceOf(text, surface))?.gloss?.startsWith(meaning) || [text, await piecesOf(text)]).toBe(true);
  });

  it('a な after too much joins the noun, not "don\'t"', async () => {
    const na = async (text) => (await piecesOf(text)).find((p) => p.surface === 'な');
    expect(await na('働き過ぎな父')).toMatchObject({ kind: 'grammar', gloss: 'before a noun', wordId: null });
    expect((await na('今行くな')).gloss).toMatch(/^don't/);
  });

  it('takes the word the line has, not one written or said alike', async () => {
    const idOf = async (text, surface) => (await pieceOf(text, surface))?.wordId;
    expect(await idOf('距離とっても遠くない', 'とっても')).toBe(132698000);
    expect(await idOf('とっても遠い', 'とっても')).toBe(100863099);
    expect(await idOf('ビートに乗る', 'ビート')).toBe(285786599);
    expect(await idOf('ビートを食べる', 'ビート')).toBe(110442099);
    expect(await idOf('写真をとって', 'とって')).toBe(129879000);
    expect(await idOf('手をとって', 'とって')).toBe(132698000);
    expect(await idOf('食事をとって', 'とって')).toBe(202103000);
  });

  it('reads a word as this line sings it', async () => {
    const said = async (text, surface) => (await pieceOf(text, surface))?.reading;
    expect(await said('その時まで待つ', '時')).toBe('とき');
    expect(await said('6時まで待つ', '時')).not.toBe('とき');
    expect(await said('ハート型の雲', '型')).toBe('がた');
    expect(await said('この型の車', '型')).toBe('かた');
    const read = async (text, surface) => (await pieceOf(text, surface))?.reading;
    expect(await read('時計を止めて', '止めて')).toBe('とめて');
    expect(await read('花火が弾ける', '弾ける')).toBe('はじける');
    expect(await read('ここまで来れた', '来れた')).toBe('これた');
    expect(await read('明日も来るよ', '来る')).toBe('くる');
    expect(await read('2人で歩く', '2人')).toBe('ふたり');
    expect(await read('一歩二歩', '二歩')).toBe('にほ');
    expect(await read('理想通りの空', '通り')).toBe('どおり');
  });

  it.each([
    ['あとは任せた', 'the rest'],
    ['あとは任せる', 'the rest'],
    ['あとは私に任せて', 'the rest'],
    ['雨のあとは晴れ', 'after'],
  ])('uses the meaning of あと in %s', async (text, gloss) => {
    const piece = (await piecesOf(text)).find((p) => p.surface === 'あと');
    expect(piece).toMatchObject({ wordId: 126932000, gloss: expect.stringContaining(gloss), settled: true });
  });

  it('keeps まま whole before いる and preserves a separate まいる', async () => {
    expect(await words('このままいる')).toEqual(['この', 'まま', 'いる']);
    expect(await words('このままでいる')).toEqual(['この', 'まま', 'で', 'いる']);
    expect(await words('このまままいる')).toEqual(['この', 'まま', 'まいる']);
    expect(await words('すぐまいる')).toEqual(['すぐ', 'まいる']);
  });

  it('cuts where a listener would', async () => {
    expect(await words('傷も隠す')).toEqual(['傷', 'も', '隠す']);
    expect(await words('初めてって怖い')).toEqual(['初めて', 'って', '怖い']);
    expect(await words('私もおんなじ')).toEqual(['私', 'も', 'おんなじ']);
    expect(await words('かけがえのない宝')).toEqual(['かけがえのない', '宝']);
    expect(await words('両手いっぱいの花')).toEqual(['両手', 'いっぱい', 'の', '花']);
    expect(await words('何もかも忘れて')).toEqual(['何もかも', '忘れて']);
    expect(await words('山や川')).toEqual(['山', 'や', '川']);
  });

  it('gives a sound no dictionary has no meaning, not a wrong one', async () => {
    const bell = await pieceOf('鈴がリンリンリン', 'リンリンリン');
    expect(bell).toMatchObject({ kind: 'unknown' });
    expect(bell.gloss ?? null).toBeNull();
  });

  it('a meaning the line settles is not changed by the translation, and none is cut off in the middle of a word', async () => {
    const [, , tell] = (await piecesOf('嘘をついた', 'I breathed out a lie')).filter((p) => p.kind !== 'punct');
    expect(tell).toMatchObject({ settled: true, gloss: expect.stringMatching(/^to tell/) });
    for (const p of await piecesOf('困難を乗り越えて閉じた目を開ける')) if (p.gloss) expect(p.gloss.length).toBeLessThanOrEqual(41);
  });

  it('says what a small word does here', async () => {
    const gloss = async (text, surface) => (await pieceOf(text, surface))?.gloss;
    expect(await gloss('山や川', 'や')).toMatch(/^and/);
    expect(await gloss('どこへ行くのだろう', 'の')).toBe('explanation (plain)');
    expect(await gloss('私の本', 'の')).toMatch(/'s/);
  });
});

// いる, かける and かかる as the words around them say (utils/songContext.ts). A doubtful word is shown, never graded.
describeIfBuilt('the word the line says it is', () => {
  const { getSongLyrics } = require('../../lrclib');
  const songImport = require('../songImport');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  let next = 5000;
  const pieceAt = async (text, surface) => {
    getSongLyrics.mockResolvedValue({ id: ++next, title: 'Invented', artist: 'Nobody', durationSec: 60, synced: `[00:01.00]${text}`, plain: null });
    const song = await songImport.loadReelSong(await songImport.importSong(next, new Date(2026, 11, 22)));
    return song.lines[0].pieces.find((p) => p.surface === surface);
  };

  const IRU = 157798099;
  const NEEDED = 154664000;
  const KAKERU = 120761000;
  const BRIDGE = 220896099;
  const BET = 144484000;
  const DASH = 124472000;
  const KAKARU = 120759000;
  const ILL = 160950099;
  const SPAN = 119311000;

  it.each([
    // [line, surface, word id, gloss start, uncertain]
    // いる: after a て-form, まま, ずに, an adverb, or で/に/と/へ; a living subject; a thing that is needed
    ['このままいる', 'いる', IRU, 'to be (of animate', false],
    ['しばらくこのままいるよ', 'いる', IRU, 'to be (of animate', false],
    ['そばにいる', 'いる', IRU, 'to be (of animate', false],
    ['二人でいれば', 'いれば', IRU, 'to be (of animate', false],
    ['君といる', 'いる', IRU, 'to be (of animate', false],
    ['ずっといる', 'いる', IRU, 'to be (of animate', false],
    ['猫がいる', 'いる', IRU, 'to be (of animate', false],
    ['君がいる', 'いる', IRU, 'to be (of animate', false],
    ['子供たちがいる', 'いる', IRU, 'to be (of animate', false],
    ['鈴木さんがいる', 'いる', IRU, 'to be (of animate', false],
    ['誰かいる', 'いる', IRU, 'to be (of animate', false],
    ['お金がいる', 'いる', NEEDED, 'to be needed', false],
    ['お金がいれば', 'いれば', NEEDED, 'to be needed', false],
    ['お金がもっといる', 'いる', NEEDED, 'to be needed', false],
    ['パスポートがいる', 'いる', NEEDED, 'to be needed', false],
    ['お金はいらない', 'いらない', NEEDED, 'to be needed', false],
    ['雨がいる', 'いる', IRU, 'to be (of animate', true],
    ['いるよ', 'いる', IRU, 'to be (of animate', true],
    ['いれる', 'いれる', 146561000, 'to put', true],
    ['歩いている', '歩いている', 151432000, 'to walk', false],
    ['走っている', '走っている', 140254000, 'to run', false],
    // かける: what is done it to says which
    ['橋をかける', 'かける', BRIDGE, 'to suspend between', false],
    ['虹をかけた', 'かけた', BRIDGE, 'to suspend between', false],
    ['電話をかける', 'かける', KAKERU, 'to make (a call)', false],
    ['電話をかけた', 'かけた', KAKERU, 'to make (a call)', false],
    ['電話かけて', 'かけて', KAKERU, 'to make (a call)', false],
    ['友達に電話をかける', 'かける', KAKERU, 'to make (a call)', false],
    ['電話を友達にかけた', 'かけた', KAKERU, 'to make (a call)', false],
    ['眼鏡をかけた', 'かけた', KAKERU, 'to put on (glasses', false],
    ['時間をかけて', 'かけて', KAKERU, 'to spend', false],
    ['命をかける', 'かける', BET, 'to wager', false],
    ['魔法をかけた', 'かけた', KAKERU, 'to put (a spell) on', false],
    ['塩をかけて', 'かけて', KAKERU, 'to pour', false],
    ['布団をかける', 'かける', KAKERU, 'to put on (e.g. a blanket)', false],
    ['服をかける', 'かける', KAKERU, 'to hang up', false],
    ['絵を壁にかけた', 'かけた', KAKERU, 'to hang up', false],
    ['鍵をかけて', 'かけて', KAKERU, 'to lock', false],
    ['声をかけた', 'かけた', KAKERU, 'to call out (to)', false],
    ['迷惑をかける', 'かける', KAKERU, 'to cause', false],
    ['音楽をかける', 'かける', KAKERU, 'to turn on', true],
    ['腰をかける', 'かける', KAKERU, 'to sit down', true],
    ['空をかける', 'かける', DASH, 'to run', true],
    ['いすにかけてください', 'かけてください', KAKERU, 'to sit down', false],
    ['ソファーにかけた', 'かけた', KAKERU, 'to sit down', false],
    ['君にかける', 'かける', KAKERU, 'to hang up', true],
    ['橋を駆けた', '駆けた', DASH, 'to run', false],
    ['橋を架ける', '架ける', BRIDGE, 'to suspend between', false],
    ['橋を掛ける', '掛ける', KAKERU, 'to hang up', true],
    // かかる
    ['風邪にかかった', 'かかった', ILL, 'to contract', false],
    ['病気にかかる', 'かかる', ILL, 'to contract', false],
    ['魔法にかかった', 'かかった', KAKARU, 'to come under (a spell)', false],
    ['時間がかかる', 'かかる', KAKARU, 'to take', false],
    ['時間がかかった', 'かかった', KAKARU, 'to take', false],
    ['三分かかった', 'かかった', KAKARU, 'to take', false],
    ['お金が結構かかる', 'かかる', KAKARU, 'to take', false],
    ['橋がかかる', 'かかる', SPAN, 'to span', false],
    ['月がかかる', 'かかる', KAKARU, 'to hang', false],
    ['エンジンがかかった', 'かかった', KAKARU, 'to start', false],
    ['電話がかかってきた', 'かかってきた', KAKARU, 'to get a call', false],
    ['鍵がかかった', 'かかった', KAKARU, 'to be locked', false],
    ['かかってこい', 'かかってこい', KAKARU, 'to take', true],
    ['君にかかっている', 'かかっている', KAKARU, 'to take', true],
    // ある, and a word in kana with a real rival
    ['本がある', 'ある', 129640000, 'to be; to exist', false],
    ['そこにある', 'ある', 129640000, 'to be; to exist', false],
    ['君にあった', 'あった', 129640000, 'to be; to exist', true],
    ['あめが降っている', 'あめ', 117190000, 'rain', false],
    // a living thing by its last kanji; 子 in the name of a thing is not one
    ['小鳥がいる', 'いる', IRU, 'to be (of animate', false],
    ['黒猫がいる', 'いる', IRU, 'to be (of animate', false],
    ['野良犬がいる', 'いる', IRU, 'to be (of animate', false],
    ['迷子がいる', 'いる', IRU, 'to be (of animate', false],
    ['椅子がいる', 'いる', IRU, 'to be (of animate', true],
    ['帽子がいる', 'いる', IRU, 'to be (of animate', true],
    // かける where a set phrase of another verb would take over
    ['壁に絵をかけた', 'かけた', KAKERU, 'to hang up', false],
    ['絵をかける', 'かける', KAKERU, 'to hang up', true],
    // ある is never 会う; あった is, after a person or with no noun
    ['きちんとあるの', 'ある', 129640000, 'to be; to exist', false],
    ['奇跡ってあると', 'ある', 129640000, 'to be; to exist', false],
    ['きっとある', 'ある', 129640000, 'to be; to exist', false],
    ['いいことあった', 'あった', 129640000, 'to be; to exist', false],
    ['夢ってあって', 'あって', 129640000, 'to be; to exist', false],
    ['君とあった', 'あった', 129640000, 'to be; to exist', true],
    ['あった', 'あった', 129640000, 'to be; to exist', true],
    // いられる is いる
    ['友達じゃいられない', 'いられない', IRU, 'to be (of animate', false],
    ['いられる場所', 'いられる', IRU, 'to be (of animate', false],
    ['休まずにいれる', 'いれる', IRU, 'to be', false],
    // あれ "that", not "be!"
    ['あれは夢だ', 'あれ', 100058099, 'that', false],
    ['あれが星だ', 'あれ', 100058099, 'that', false],
    ['あれもいい', 'あれ', 100058099, 'that', false],
    ['あれを見て', 'あれ', 100058099, 'that', false],
    ['あれですか', 'あれ', 100058099, 'that', false],
    ['僕はあれを見た', 'あれ', 100058099, 'that', false],
    ['あればいい', 'あれば', 129640000, 'to be; to exist', false],
    ['光あれ', 'あれ', 129640000, 'to be; to exist', false],
    // the learner's plan
    ['橋をかける', 'かける', BRIDGE, 'to suspend between', false],
  ])('%s: %s is %s "%s" (doubt %s)', async (text, surface, id, gloss, uncertain) => {
    const piece = await pieceAt(text, surface);
    expect({ id: piece?.wordId, gloss: piece?.gloss?.slice(0, gloss.length), uncertain: !!piece?.uncertain }).toEqual({ id, gloss, uncertain });
    // the word, its reading and its meanings are one entry's
    const row = await mockDb.getFirstAsync('SELECT reading, senses FROM words WHERE id = ?', piece.wordId);
    if (piece.reading && !piece.form) expect(piece.reading).toBe(row.reading);
    const glosses = JSON.parse(row.senses).flatMap((s) => s.glosses);
    if (!/^to (?:put \(a spell|come under|get a call|lock|call out|cause|turn on|sit down|come in|be locked)/.test(piece.gloss)) expect(glosses.some((g) => g.startsWith(gloss.split(';')[0]))).toBe(true);
    for (const option of piece.options ?? []) expect(await mockDb.getFirstAsync('SELECT 1 AS n FROM words WHERE id = ?', option.wordId)).toBeTruthy();
    if (piece.options) expect(piece.options[0].wordId).toBe(piece.wordId);
  });

  it.each([
    ['壁に絵をかけた', null],
    ['絵をかける', null],
    ['絵を描く', '絵を描く'],
    ['手に入れる', '手に入れる'],
    ['穴が空いた', '穴が空く'],
  ])('%s: the set phrase is %s', async (text, phrase) => {
    getSongLyrics.mockResolvedValue({ id: ++next, title: 'Invented', artist: 'Nobody', durationSec: 60, synced: `[00:01.00]${text}`, plain: null });
    const song = await songImport.loadReelSong(await songImport.importSong(next, new Date(2026, 11, 22)));
    const found = song.lines[0].pieces.find((p) => p.phrase)?.phrase;
    expect(found ? found.base.map((b) => b.text).join('') : null).toBe(phrase);
  });
});

// あめ, 段々, かぎ, and the dates, durations and counters a number says (utils/songNumbers.ts).
describeIfBuilt('the word the things around say, and how a number is read', () => {
  const { getSongLyrics } = require('../../lrclib');
  const songImport = require('../songImport');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  let next = 9000;
  const lineOf = async (text) => {
    getSongLyrics.mockResolvedValue({ id: ++next, title: 'Invented', artist: 'Nobody', durationSec: 60, synced: `[00:01.00]${text}`, plain: null });
    const song = await songImport.loadReelSong(await songImport.importSong(next, new Date(2026, 11, 22)));
    return song.lines[0].pieces;
  };

  const RAIN = 117190000;
  const CANDY = 115352099;
  const SLOWLY = 159735000;
  const KEY = 126049000;
  const HOOK = 163296099;
  const TSUITACHI = 222504001;
  const ICHINICHI = 157626000;
  const FUTSUKA = 146290001;
  const MIKKA = 130133001;
  const ITSUKA = 126857001;
  const TOOKA = 133500001;
  const HATSUKA = 160085001;
  const JUPPUN = 133507001;
  const ENOUGH = 133508000;
  const AFTER = 214763000;
  const BEFORE = 139258000;

  it.each([
    // [line, surface, word id, reading, gloss start, uncertain]
    ['あめが降っている', 'あめ', RAIN, null, 'rain', false],
    ['あめがやんだ', 'あめ', RAIN, null, 'rain', false],
    ['あめに濡れた', 'あめ', RAIN, null, 'rain', false],
    ['あめの音', 'あめ', RAIN, null, 'rain', false],
    ['冷たいあめ', 'あめ', RAIN, null, 'rain', false],
    ['あめを食べた', 'あめ', CANDY, null, '(hard) candy', false],
    ['あめをなめる', 'あめ', CANDY, null, '(hard) candy', false],
    ['甘いあめ', 'あめ', CANDY, null, '(hard) candy', false],
    ['あめの味', 'あめ', CANDY, null, '(hard) candy', false],
    ['あめを見た', 'あめ', RAIN, null, 'rain', true],
    ['段々暗くなった', '段々', SLOWLY, 'だんだん', 'gradually', false],
    ['段々と寒くなる', '段々', SLOWLY, 'だんだん', 'gradually', false],
    ['段々を上る', '段々', SLOWLY, 'だんだん', 'steps', false],
    ['段々に座る', '段々', SLOWLY, 'だんだん', 'gradually', false],
    ['段々の畑', '段々', SLOWLY, 'だんだん', 'steps', false],
    ['だんだん寒くなる', 'だんだん', SLOWLY, null, 'gradually', false],
    ['かぎに服をかける', 'かぎ', HOOK, null, 'hook', false],
    ['かぎにコートをかけた', 'かぎ', HOOK, null, 'hook', false],
    ['かぎをかけた', 'かぎ', KEY, null, 'lock', false],
    ['家のかぎをなくした', 'かぎ', KEY, null, 'key', false],
    ['今日は一月一日です', '一日', TSUITACHI, 'ついたち', 'first day', false],
    ['毎月一日に', '一日', TSUITACHI, 'ついたち', 'first day', false],
    ['４月１日', '１日', TSUITACHI, 'ついたち', 'first day', false],
    ['4月1日に会う', '1日', TSUITACHI, 'ついたち', 'first day', false],
    ['一日歩いた', '一日', ICHINICHI, 'いちにち', 'one day', false],
    ['1日歩いた', '1日', ICHINICHI, 'いちにち', 'one day', false],
    ['一日中雨だった', '一日中', 116550000, 'いちにちじゅう', 'all day', false],
    ['1日中雨だった', '1日中', 116550000, 'いちにちじゅう', 'all day', false],
    ['三月二日', '二日', FUTSUKA, 'ふつか', '2nd day', false],
    ['二日に会う', '二日', FUTSUKA, 'ふつか', '2nd day', false],
    ['二日の朝', '二日', FUTSUKA, 'ふつか', '2nd day', false],
    ['二日後に', '二日', FUTSUKA, 'ふつか', 'two days', false],
    ['2日後', '2日', FUTSUKA, 'ふつか', 'two days', false],
    ['三日間', '三日', MIKKA, 'みっか', 'three days', false],
    ['五日かかる', '五日', ITSUKA, 'いつか', 'five days', false],
    ['十日ぶり', '十日', TOOKA, 'とおか', 'ten days', false],
    ['二十日ほど', '二十日', HATSUKA, 'はつか', '20 days', false],
    ['二日も待った', '二日', FUTSUKA, 'ふつか', 'two days', false],
    ['二日目', '二日', FUTSUKA, 'ふつか', 'two days', false],
    ['二日が過ぎた', '二日', FUTSUKA, 'ふつか', '2nd day', true],
    ['十分かかる', '十分', JUPPUN, 'じゅっぷん', 'ten minutes', false],
    ['駅まで十分かかる', '十分', JUPPUN, 'じゅっぷん', 'ten minutes', false],
    ['十分待った', '十分', JUPPUN, 'じゅっぷん', 'ten minutes', false],
    ['九時十分', '十分', JUPPUN, 'じゅっぷん', 'ten minutes', false],
    ['駅から十分', '十分', JUPPUN, 'じゅっぷん', 'ten minutes', false],
    ['10分後', '10分', JUPPUN, 'じゅっぷん', 'ten minutes', false],
    ['十分だ', '十分だ', ENOUGH, 'じゅうぶんだ', 'enough', false],
    ['十分な時間', '十分な', ENOUGH, 'じゅうぶんな', 'enough', false],
    ['もう十分', '十分', ENOUGH, 'じゅうぶん', 'enough', false],
    ['十分すぎる', '十分すぎる', ENOUGH, 'じゅうぶんすぎる', 'enough', false],
    ['十分', '十分', ENOUGH, 'じゅうぶん', 'enough', true],
    ['三分の一', '三分', 130157000, 'さんぶん', 'trisection', false],
    ['三分待つ', '三分', 181404001, 'さんぷん', 'three minutes', false],
    ['3分かかる', '3分', 181404001, 'さんぷん', 'three minutes', false],
    ['一分後', '一分', 116629001, 'いっぷん', 'one minute', false],
    ['一分の隙', '一分', 116627000, 'いちぶ', 'one tenth', false],
    ['二分かかる', '二分', 221918001, 'にふん', 'two minutes', false],
    ['四分待つ', '四分', 286321800, 'よんぷん', 'four minutes', false],
    ['五分後', '五分', 203935001, 'ごふん', 'five minutes', false],
    ['六分かかる', '六分', 205615000, 'ろっぷん', 'six minutes', false],
    ['八分待った', '八分', 203858000, 'はっぷん', 'eight minutes', false],
    ['五分後', '後', AFTER, 'ご', 'after', false],
    ['三日後', '後', AFTER, 'ご', 'after', false],
    ['一年後', '後', AFTER, 'ご', 'after', false],
    ['三時間後', '後', AFTER, 'ご', 'after', false],
    ['三日前', '前', BEFORE, 'まえ', 'ago', false],
    ['五分前', '前', BEFORE, 'まえ', 'ago', false],
    ['三回目', '目', 160489000, 'め', '-th (ordinal)', true],
    ['一人目', '目', 160489000, 'め', '-th (ordinal)', true],
    ['三度目', '目', 160489000, 'め', '-th (ordinal)', true],
    ['3番目', '番目', 148241000, 'ばんめ', 'the nth', false],
    ['九時半', '時半', 165848000, 'じはん', 'half', false],
    ['絵をかく', 'かく', 134395000, null, 'to draw', false],
    ['図をかいた', 'かいた', 134395000, null, 'to draw', false],
    ['漫画をかいている', 'かいている', 134395000, null, 'to draw', false],
    ['似顔絵をかいた', 'かいた', 134395000, null, 'to draw', false],
    ['字をかく', 'かく', 134395000, null, 'to write', false],
    ['手紙をかいた', 'かいた', 134395000, null, 'to write', false],
    ['名前をかく', 'かく', 134395000, null, 'to write', false],
    ['日記をかいた', 'かいた', 134395000, null, 'to write', false],
    ['汗をかく', 'かく', 139997099, null, 'to perspire', false],
    ['汗をたくさんかいた', 'かいた', 139997099, null, 'to perspire', false],
    ['頭をかく', 'かく', 139997099, null, 'to scratch', false],
    ['背中をかいた', 'かいた', 139997099, null, 'to scratch', false],
    ['いびきをかく', 'かく', 139997099, null, 'to scratch', true],
    ['何かをかく', 'かく', 139997099, null, 'to scratch', true],
    ['あと三分だけ', 'あと', 126932000, null, 'more', false],
    ['あと少し', 'あと', 126932000, null, 'more', false],
    ['あと一歩', 'あと', 126932000, null, 'more', false],
    ['あとちょっと', 'あと', 126932000, null, 'more', false],
    ['あともう少し', 'あと', 126932000, null, 'more', false],
    ['後少し', '後', 126932000, 'あと', 'more', false],
    ['後三日', '後', 126932000, 'あと', 'more', false],
    ['あとで行く', 'あとで', 126935000, null, 'later (on)', false],
    ['ひとりきり', 'ひとりきり', expect.any(Number), null, 'all on one', false],
    ['あれきり', 'きり', 138380000, null, 'just; only', false],
    ['あれきり', 'あれ', 100058099, null, 'that', false],
  ])('%s: %s is %s %s "%s" (doubt %s)', async (text, surface, id, reading, gloss, uncertain) => {
    const pieces = await lineOf(text);
    const piece = pieces.find((p) => p.surface === surface);
    expect([piece?.wordId, piece?.reading, piece?.gloss?.slice(0, gloss.length).toLowerCase(), !!piece?.uncertain]).toEqual([id, reading, gloss.toLowerCase(), uncertain]);
  });

  it.each([
    ['百回', 'ひゃっ|かい'],
    ['100回', '100|かい'],
    ['八百', 'はっ|ぴゃく'],
    ['六百', 'ろっ|ぴゃく'],
    ['八千', 'はっ|せん'],
    ['三百円', 'さんびゃく|えん'],
    ['三千', 'さんぜん'],
    ['六匹', 'ろっ|ぴき'],
    ['三匹', 'さん|びき'],
    ['一匹', 'いっぴき'],
    ['3本', '3|ぼん'],
    ['十回', 'じっかい'],
    ['四時', 'よじ'],
    ['七時に起きる', 'しちじ|に|おきる'],
    ['九時半', 'く|じはん'],
    ['3時', '3|じ'],
    ['四人', 'よにん'],
    ['四月', 'しがつ'],
    ['九月', 'くがつ'],
    ['4月', '4|がつ'],
    ['15分', '15|ふん'],
    ['一人', 'ひとり'],
    ['二人', 'ふたり'],
    ['二十歳', 'はたち'],
    ['三日月', 'みかづき'],
    ['一番', 'いちばん'],
    ['一緒', 'いっしょ'],
  ])('%s is read %s', async (text, said) => {
    const pieces = await lineOf(text);
    expect(pieces.map((p) => p.reading ?? p.surface).join('|')).toBe(said);
  });
});

describeIfBuilt('a text that is another word’s own headword', () => {
  const { breakDownTexts } = require('../breakdown');
  const { withHeadwords } = require('../songWords');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it.each([
    ['段々', 159735000],
    ['身体', 140914000],
    ['香', 158982000],
  ])('%s is %s', async (text, id) => {
    const [{ pieces }] = await breakDownTexts([text]);
    const [out] = await withHeadwords([pieces]);
    expect(out[0].match.word.id).toBe(id);
  });
});

// 要る has no potential in use: a kana いれる is いる said casually, or 入れる, and never saved as 要る.
describeIfBuilt('a kana いれる', () => {
  const { breakDownTexts } = require('../breakdown');
  const { correctedPieces } = require('../songWords');
  const { toSongPieces } = require('../songImport');
  const { settleContext } = require('../../../utils/songContext');
  const { newWordIds } = require('../../../utils/reelsView');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  const IRU = 157798099;
  const PUT = 146561000;
  const NEEDED = 154664000;
  const lineOf = async (text) => toSongPieces((await correctedPieces(await breakDownTexts([text])))[0]);

  it('offers both meanings of いれたら without silently saving either one', async () => {
    const pieces = await lineOf('このままいれたら');
    expect(pieces.map((p) => p.surface)).toEqual(['この', 'まま', 'いれたら']);
    expect(pieces[2].form).toMatch(/Potential.*たら/);
    const ids = newWordIds({ pieces }, () => undefined);
    for (const id of [IRU, PUT, 130207000]) expect(ids).not.toContain(id);
  });

  it.each([
    // [line, surface, word id, options]
    ['休まずにいれる', 'いれる', IRU, undefined],
    ['君といれる', 'いれる', IRU, undefined],
    ['このままいれたら', 'いれたら', IRU, [IRU, PUT]],
    ['ずっとこのままいれたらいいな', 'いれたら', IRU, [IRU, PUT]],
    ['これをこのままいれたら', 'いれたら', PUT, undefined],
    ['箱に入れたら', '入れたら', PUT, undefined],
    ['このままでいれたら', 'いれたら', IRU, undefined],
    ['友達でいれたら', 'いれたら', IRU, undefined],
    ['泣かないでいれる', 'いれる', IRU, undefined],
    ['子供じゃいれない', 'いれない', IRU, undefined],
    ['死んでもいれる', 'いれる', IRU, undefined],
    ['塩をいれる', 'いれる', PUT, undefined],
    ['手にいれる', 'いれる', PUT, undefined],
    ['ポケットにいれた', 'いれた', PUT, undefined],
    ['お茶をいれた', 'いれた', PUT, undefined],
    ['お茶をお湯でいれる', 'いれる', PUT, undefined],
    ['力をいれて', 'いれて', PUT, undefined],
    ['ここにいれる', 'いれる', PUT, [PUT, IRU]],
    ['そばにいれたら', 'いれたら', PUT, [PUT, IRU]],
    ['一緒にいれる', 'いれる', PUT, [PUT, IRU]],
    ['いれない', 'いれない', PUT, [PUT, IRU]],
    ['いれば', 'いれば', IRU, [IRU, NEEDED]],
  ])('%s: %s is %s', async (text, surface, id, options) => {
    const piece = (await lineOf(text)).find((p) => p.surface === surface);
    expect([piece.wordId, !!piece.uncertain, piece.options?.map((o) => o.wordId)]).toEqual([id, !!options, options]);
  });

  it('a doubtful word whose meant word is not offered has no word to save', async () => {
    // without the dictionary's いる (`correctedPieces` adds it)
    const [{ pieces }] = await breakDownTexts(['休まずにいれる']);
    const made = toSongPieces(settleContext(pieces));
    const piece = made.find((p) => p.surface === 'いれる');
    expect(piece).toMatchObject({ kind: 'word', wordId: null, gloss: null, uncertain: true });
    expect([piece.options, piece.base, piece.form]).toEqual([undefined, undefined, undefined]);
    expect(newWordIds({ pieces: made }, () => undefined)).not.toContain(NEEDED);
  });
});
