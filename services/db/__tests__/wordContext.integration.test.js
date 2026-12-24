/** @jest-environment node */
/**
 * Which word and meaning the words around one say (docs/japanese-quality.md 1, 2), each rule with a sentence where it must
 * not apply. On the real dictionary, through the breakdown every screen uses.
 */
const { createNodeDatabase } = require('../__testSupport__/nodeDatabase');
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
const { breakDownTexts } = require('../breakdown');

beforeAll(() => {
  mockDb = createNodeDatabase();
});

const read = (p) => p.furigana.map((f) => f.reading || f.text).join('');
/** The piece of the text that begins with `at`: "word/reading first gloss". */
async function shown(text, at) {
  const [{ pieces }] = await breakDownTexts([text]);
  const piece = pieces.find((p) => p.text.startsWith(at));
  if (!piece) return `cut ${pieces.map((p) => p.text).join('/')}`;
  if (piece.kind === 'unknown') return `${piece.name ? 'name' : 'unknown'} ${read(piece)}`;
  return `${piece.match.word.word}/${piece.match.word.reading} ${piece.match.word.senses[0].glosses[0]}`;
}

describe('what a verb is said of', () => {
  it.each([
    ['風邪をひきました。', 'ひき', '引く/ひく to catch (a cold)'],
    ['ピアノをひきました。', 'ひき', '弾く/ひく to play (a stringed or keyboard instrument)'],
    ['お腹がすきました。', 'すき', '空く/すく to be hungry'],
    ['先生に聞いてください。', '聞い', '聞く/きく to ask'],
    ['音楽を聞いてください。', '聞い', '聞く/きく to listen (e.g. to music)'],
    ['電気を消す。', '消す', '消す/けす to turn off (a light, TV, heater, etc.)'],
    ['字を消す。', '消す', '消す/けす to erase'],
    ['学校に通っています。', '通って', '通う/かよう to go to (school, work, etc.)'],
    ['橋を通ってください。', '通って', '通る/とおる to go by'],
    ['バスを降ります。', '降り', '降りる/おりる to alight (e.g. from bus)'],
    ['雨が降ります。', '降り', '降る/ふる to fall (of rain, snow, ash, etc.)'],
    ['かぎを忘れた。', 'かぎ', '鍵/かぎ key'],
    ['先生に花をあげました。', 'あげ', '上げる/あげる to give'],
    ['先生に手をあげました。', 'あげ', '上げる/あげる to raise'],
    // って is the て-form of 行く alone; 泣く makes 泣いて
    ['彼女は医者になって帰ってきた。', 'なって', '成る/なる to become'],
    ['彼女は先生になって子供に教えた。', 'なって', '成る/なる to become'],
    ['駅に店ができました。', 'でき', '出来る/できる to come into existence'],
  ])('%s: %s is %s', async (text, at, expected) => expect(await shown(text, at)).toBe(expected));
});

describe('one word, by what stands around it', () => {
  it.each([
    ['いいえ、もう結構です。', '結構', '結構/けっこう no, thank you'],
    ['結構なお庭ですね。', '結構', '結構/けっこう splendid'],
    ['もう一杯いかがですか。', '一杯', '一杯/いっぱい one cup (of)'],
    ['お腹がいっぱいです。', 'いっぱい', '一杯/いっぱい full'],
    ['もう一杯いかがですか。', 'もう', 'もう/もう more'],
    ['もう食べました。', 'もう', 'もう/もう already'],
    ['辛いカレーを食べた。', '辛い', '辛い/からい spicy'],
    ['辛い夜だった。', '辛い', '辛い/つらい painful'],
    ['熱が三十九度あります。', '熱', '熱/ねつ fever'],
    ['太陽の熱を使う。', '熱', '熱/ねつ heat'],
    ['遅くなってすみません。', '遅く', '遅い/おそい late'],
    ['足が遅い。', '遅い', '遅い/おそい slow'],
    ['一人で行く。', '一人', '一人/ひとり by oneself'],
    ['子供が一人いる。', '一人', '一人/ひとり one person'],
    ['無理しないで。', '無理', '無理/むり to work too hard'],
    ['それは無理です。', '無理', '無理/むり impossible'],
    ['重い病気になった。', '重い', '重い/おもい serious (punishment, illness, etc.)'],
    ['重い荷物を持つ。', '重い', '重い/おもい heavy'],
    ['背が高い人です。', '高い', '高い/たかい high'],
    ['明るい人です。', '明るい', '明るい/あかるい cheerful'],
    ['明るい部屋です。', '明るい', '明るい/あかるい light'],
    ['信号が青になった。', '青', '青/あお green light (traffic)'],
    ['青が好きです。', '青', '青/あお blue'],
    ['日が沈む。', '日', '日/ひ sun'],
    ['その日は雨だった。', '日', '日/ひ day'],
    ['木で作った机。', '木', '木/き wood'],
    ['木が三本ある。', '木', '木/き tree'],
    ['若く見える。', '見える', '見える/みえる to look'],
    ['海が見える。', '見える', '見える/みえる to be seen'],
    ['彼は私に冷たい。', '冷たい', '冷たい/つめたい (emotionally) cold'],
    ['冷たい水を飲む。', '冷たい', '冷たい/つめたい cold (to the touch)'],
    ['手が冷たい。', '冷たい', '冷たい/つめたい cold (to the touch)'],
    ['料理教室に通う。', '教室', '教室/きょうしつ class'],
    ['教室に入る。', '教室', '教室/きょうしつ classroom'],
    ['バスの代わりに歩く。', '代わり', '代わり/かわり instead (of)'],
    ['時計が五分遅れている。', '遅れ', '遅れる/おくれる to be slow (of a clock or watch)'],
    ['電車が五分遅れている。', '遅れ', '遅れる/おくれる to be late'],
    ['願いはかなえられた。', 'かなえ', '叶える/かなえる to grant (request, wish)'],
    ['夢がかなった。', 'かなった', '叶う/かなう to come true (of a dream, wish, etc.)'],
  ])('%s: %s is %s', async (text, at, expected) => expect(await shown(text, at)).toBe(expected));
});

// Only the kinds of phrase the translations were counted for (utils/oddCompanions.json): shown, not asked.
describe('a word said with one that takes its everyday meaning away', () => {
  const askedOf = async (text, at) => {
    const { toSongPieces } = require('../songImport');
    const [{ pieces }] = await breakDownTexts([text]);
    return !toSongPieces(pieces).find((p) => p.surface.startsWith(at)).open;
  };
  it.each([
    ['絵を書く。', '書く', false],
    ['手紙を書く。', '書く', true],
    ['目が覚めた。', '目', false],
    ['目が大きい。', '目', true],
  ])('%s: %s may be asked: %s', async (text, at, expected) => expect(await askedOf(text, at)).toBe(expected));
});

describe('names', () => {
  it.each([
    ['田中さんは先生です。', '田中', 'name たなか'],
    ['もしもし、山本ですが。', '山本', 'name やまもと'],
    ['森さんが来た。', '森', 'name もり'],
    ['葛西さんが来た。', '葛西', 'name 葛西'],
  ])('%s: %s is %s', async (text, at, expected) => expect(await shown(text, at)).toBe(expected));

  it('森 alone is a forest', async () => expect(await shown('森に行く。', '森')).toMatch(/^森\/もり /));
});

describe('readings', () => {
  const reading = async (text) => (await breakDownTexts([text]))[0].pieces.map((p) => (p.furigana ? read(p) : p.text)).join('');
  it.each([
    ['これは何ですか。', 'これはなんですか。'],
    ['何をしますか。', 'なにをしますか。'],
    ['何時まで', 'なんじまで'],
    ['何分ですか。', 'なんぷんですか。'],
    ['三階です。', 'さんがいです。'],
    ['四時です。', 'よじです。'],
    ['六百円', 'ろっぴゃくえん'],
  ])('%s is read %s', async (text, expected) => expect(await reading(text)).toBe(expected));
});
