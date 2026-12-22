/**
 * What the breakdown of a song line says (docs/songs.md 11.10): the words the dictionary has, how the phrases belong
 * together, and the line word for word in English order. Invented lines, never real lyrics. Against the built dict.db.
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
    const { blocks, order } = lineBreakdown(await piecesOf(text, english), 50, english || null);
    return {
      blocks: blocks.map((b) => [b.text, plain(b.english), b.link ? [b.link.to, b.link.how].filter(Boolean).join(' ') : null]),
      order: order.map((clause) => clause.map(plain).join(' · ')).join(' / '),
    };
  };

  it('says each phrase as it stands in the line, with the phrase it belongs to', async () => {
    const { blocks, order } = await down('夜空に浮かんだ舟', 'A boat that floated in the night sky');
    expect(blocks).toEqual([
      ['夜空に', '[in the] night sky', '浮かんだ'],
      ['浮かんだ', 'floated', '舟 says which one'],
      ['舟', 'boat', null],
    ]);
    expect(order).toBe('boat · [that] floated · [in the] night sky');
  });

  it('tells を and が with the verb of the line', async () => {
    expect((await down('窓を開ける', 'Open the window')).blocks[0]).toEqual(['窓を', 'window', '開ける what is opened']);
    expect((await down('赤い花が咲いている', 'Red flowers are blooming')).blocks[0]).toEqual(['赤い花が', 'red flower', '咲いている who or what is blooming']);
    expect((await down('星がなかった夜', 'A night without stars')).blocks[0]).toEqual(['星が', 'star', 'なかった who or what wasn\'t there']);
  });

  it('puts "when", "if" and "that" where English has them', async () => {
    expect((await down('扉が開くと光が差す', 'When the door opens light shines in')).order).toBe('[when] door · opens / light · shines');
    expect((await down('風が吹いたら 鳥が歌う', 'When the wind blows birds sing')).order).toBe('[if] wind · blows / bird · sings');
    expect((await down('君に届けたい手紙', 'A letter I want to bring to you')).order).toBe('letter · [that] … want to deliver · you');
    expect((await down('君の帰る場所', 'The place you return to')).order).toBe('place · [that] you · returns');
  });

  it('never loses a "not"', async () => {
    const said = async (text) => (await down(text)).blocks.map((b) => b[1]);
    expect(await said('心配しないで')).toEqual(["don't worry"]);
    expect(await said('夏じゃないから')).toEqual(['[because] [not] summer']);
    expect(await said('夢じゃなかった')).toEqual(["[wasn't] dream"]);
    expect(await said('地図は必要ない')).toEqual(['[as for] map', '[not] necessary']);
    expect((await down('名前のない町')).order).toBe("town · [that] name · isn't there");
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
});
