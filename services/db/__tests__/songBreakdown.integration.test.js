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
  const down = async (text, english = '') => {
    const blocks = lineBreakdown(await piecesOf(text, english), 50, english || null);
    return {
      blocks: blocks.map((b) => [b.text, plain(b.english), b.link ? [b.link.to, b.link.how].filter(Boolean).join(' ') : null]),
      rows: blocks.flatMap((b) => b.rows.map((r) => `${r.text}: ${r.meaning}`)),
    };
  };

  it('says each phrase as it stands in the line, with the phrase it belongs to', async () => {
    const { blocks } = await down('夜空に浮かんだ舟', 'A boat that floated in the night sky');
    expect(blocks).toEqual([
      ['夜空に', '[in the] night sky', '浮かんだ says where'],
      ['浮かんだ', 'floated', '舟 says which one'],
      ['舟', 'boat', null],
    ]);
  });

  it('tells を and が with the verb of the line', async () => {
    expect((await down('窓を開ける', 'Open the window')).blocks[0]).toEqual(['窓を', 'window', '開ける what is opened']);
    expect((await down('赤い花が咲いている', 'Red flowers are blooming')).blocks[0]).toEqual(['赤い花が', 'red flower', '咲いている who or what is blooming']);
    expect((await down('星がなかった夜', 'A night without stars')).blocks[0]).toEqual(['星が', 'star', 'なかった who or what wasn\'t there']);
  });

  it('a question word before でも or ても is "no matter", and でも after a noun is "even"', async () => {
    const said = async (text, english) => (await down(text, english)).blocks.map((b) => b[1]);
    expect(await said('どんな僕でも')).toEqual(['[no matter what] kind of me']);
    expect((await down('どんな僕でも')).rows).toEqual(['どんな … でも: no matter what']);
    expect(await said('どんな朝も')).toEqual(['[no matter what] morning']);
    expect((await said('いつだって歌う'))[0]).toBe('[no matter when]');
    expect((await said('どこにいても見える')).slice(0, 2)).toEqual(['[no matter where]', 'is']);
    expect((await said('何が起きても離さない'))[0]).toBe('[no matter what]');
    expect((await said('何度転んでも立つ'))[0]).toBe('[no matter how many times]');
    expect((await said('何してるの？泣いても')).at(-1)).toBe('[even if] … cry');
    expect((await said('泣いたって走る'))[0]).toBe('[even if] … cry');
    expect(await said('この町でも', 'Even in this town')).toEqual(['[even in] this town']);
    expect((await said('会えない時でも')).at(-1)).toBe('[even] when');
    expect((await said('お茶でも飲もう'))[0]).toBe('tea [or something]');
    expect((await said('誰もいない'))[0]).toBe('anyone');
    expect((await said('涙さえも消えた'))[0]).toBe('[even] tear');
    expect(await said('優しい君も')).toEqual(['tender you [too]']);
  });

  it('する is not always "do"', async () => {
    const said = async (text) => (await down(text)).blocks;
    expect(await said('猫の形をしている')).toEqual([['猫の形を', 'form [of] cat', 'している what it has'], ['している', 'have', null]]);
    expect((await said('青い目をした猫')).slice(0, 2)).toEqual([['青い目を', 'blue eye', 'した what it has'], ['した', 'have', '猫 says which one']]);
    expect(await said('歌にする')).toEqual([['歌に', 'song', 'する what it becomes'], ['する', 'make it', null]]);
    expect((await said('寂しくしないで')).at(-1)[1]).toBe("don't make");
    expect((await said('いい匂いがする')).map((b) => b[1])).toEqual(['good', 'smell']);
    expect((await said('口にする'))[0][1]).toBe('say');
    expect((await said('恋をしてた'))[0][1]).toBe('was in love');
    expect((await said('気にしないで'))[0][1]).toBe("don't mind");
    expect((await said('宿題をしている')).at(-1)[1]).toBe('is doing');
  });

  it('says A の B in one piece, as English has it', async () => {
    const { blocks, rows } = await down('心の奥で眠る');
    expect(blocks[0]).toEqual(['心の奥で', '[deep inside] the heart', '眠る says where']);
    expect(rows).not.toContain('で: at / by / with');
    const said = async (text) => (await down(text)).blocks[0][1];
    expect(await said('時計の針')).toBe('hand [of] clock');
    expect(await said('君の前で踊る')).toBe('[in front of] you');
    expect(await said('光の中へ')).toBe('[into] the light');
    expect(await said('今日の気持ち')).toBe("today's feeling");
    expect(await said('その日のこと')).toBe('[everything about] that day');
    expect(await said('本当の僕')).toBe('real me');
    expect(await said('僕のために')).toBe('[for] me');
  });

  it('every phrase leads on to the one it belongs to, down to the verb', async () => {
    const chain = async (text) => lineBreakdown(await piecesOf(text), 50).map((b) => [b.text, b.to]);
    expect(await chain('僕は夜空に浮かぶ舟を見た')).toEqual([['僕は', 4], ['夜空に', 2], ['浮かぶ', 3], ['舟を', 4], ['見た', null]]);
    expect(await chain('窓を開けて歌う')).toEqual([['窓を', 1], ['開けて', 2], ['歌う', null]]);
    // って closes what is said: the topic in it does not reach the verb after it.
    expect((await chain('冬は夢って星が光る'))[0]).toEqual(['冬は', null]);
    expect(await chain('雨、風')).toEqual([['雨', null], ['風', null]]);
  });

  it('a particle has the one meaning it has here, or none is claimed', async () => {
    const first = async (text) => (await down(text)).blocks[0].slice(1);
    expect(await first('手で隠す')).toEqual(['[with] hand', '隠す says how']);
    expect(await first('猫になる')).toEqual(['cat', 'なる what it becomes']);
    expect(await first('君に会う')).toEqual(['you', '会う says whom']);
    expect(await first('ここにいる')).toEqual(['[here]', 'いる says where']);
    expect(await first('夜に歌う')).toEqual(['[at] night', '歌う says when']);
    expect(await first('昨日と違う')).toEqual(['[from] yesterday', '違う']);
    expect(await first('雨と風')).toEqual(['rain [and]', null]);
    expect(await first('友達に救われた')).toEqual(['[by] friend', '救われた says who does it']);
    expect((await down('噂に悩む')).rows.join()).not.toMatch(/ \/ /);
  });

  it('時 and せい after a verb are "when" and "because"', async () => {
    const { blocks, rows } = await down('星が光った時は');
    expect(blocks.slice(1)).toEqual([['光った', 'shone', '時 says when'], ['時は', '[when]', null]]);
    expect(rows.filter((r) => r.startsWith('〜とき')).length).toBeLessThan(2);
    expect((await down('夢を見たせい')).blocks.at(-1)[1]).toBe('[because]');
  });

  it('a meaning another word of the line has said is not taken twice', async () => {
    const pieces = await piecesOf('心の奥', 'The bottom of our hearts');
    expect(pieces.find((p) => p.surface === '奥').gloss).toMatch(/^depths/);
  });

  it('never loses a "not"', async () => {
    const said = async (text) => (await down(text)).blocks.map((b) => b[1]);
    expect(await said('心配しないで')).toEqual(["don't worry"]);
    expect(await said('夏じゃないから')).toEqual(['[because] [not] summer']);
    expect(await said('夢じゃなかった')).toEqual(["[wasn't] dream"]);
    expect(await said('地図は必要ない')).toEqual(['[as for] map', '[not] necessary']);
    expect((await down('名前のない町')).blocks[1][1]).toBe("isn't there");
  });

  it('says ように, まま, だけ and よりも in the English', async () => {
    const said = async (text) => (await down(text)).blocks.map((b) => b[1]);
    expect(await said('忘れないように')).toEqual(["[so that] don't forget"]);
    expect(await said('囁くように')).toEqual(['[as if] whisper']);
    expect(await said('秘めたまま')).toEqual(['[still] hid']);
    expect(await said('強さだけじゃない')).toEqual(['[not] [only] strength']);
    expect((await said('誰よりも光る'))[0]).toBe('[than] anyone');
    expect(await said('ひとりじゃない')).toEqual(['[not] alone']);
  });

  it('says a state as a state, and a noun with する as a verb', async () => {
    const said = async (text) => (await down(text)).blocks.map((b) => b[1]);
    expect(await said('分かっている')).toEqual(['understand']);
    expect(await said('分かってきた')).toEqual(['came to understand']);
    expect(await said('想像した')).toEqual(['imagined']);
  });

  it('じゃない after a verb asks to agree', async () => {
    expect((await down('癖があるじゃない')).blocks.at(-1)[1]).toBe('is there [right?]');
  });

  it('says a set phrase as one: 勇気を手に入れる is to obtain courage', async () => {
    const { blocks } = await down('勇気を手に入れる', 'Get courage');
    expect(blocks).toEqual([
      ['勇気を', 'courage', '手に入れる what is obtained'],
      ['手に入れる', 'obtain', null],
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
    ['もう一度歌う', 'もう', 'further; more'],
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

  it('reads a word as this line sings it', async () => {
    const read = async (text, surface) => (await pieceOf(text, surface))?.reading;
    expect(await read('時計を止めて', '止めて')).toBe('とめて');
    expect(await read('花火が弾ける', '弾ける')).toBe('はじける');
    expect(await read('ここまで来れた', '来れた')).toBe('これた');
    expect(await read('明日も来るよ', '来る')).toBe('くる');
    expect(await read('2人で歩く', '2人')).toBe('ふたり');
    expect(await read('一歩二歩', '二歩')).toBe('にほ');
    expect(await read('理想通りの空', '通り')).toBe('どおり');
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
