/**
 * Words from a photo on the learner's own course page (Agora Sofia, lesson 7, "new words"): a table of
 * Дума | Превод | Пример, the word in kana with its kanji spelling in brackets (おしえます [教えます]), verbs in the
 * ます form, the translation in Bulgarian and a kana-only example spaced by phrase. The fixtures are the page as
 * iOS text recognition may read it: row by row (some rows as three lines, some as one) and column by column. Both
 * must give every table word with the right entry and its own row's example, and none of the Bulgarian. Keep
 * passing, like the Shirabe fixture. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

const fixture = (name) =>
  fs
    .readFileSync(path.join(__dirname, 'fixtures', name), 'utf8')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => line.trim());

/** The page's rows: the word's id (JMdict ent_seq * 100 + spelling, 99 = kana only), its spelling, the example. */
const ROWS = [
  [135232000, '上げる', 'ほんをあげました。'], // あげます: "to give" is a sense of 上げる (usually kana)
  [153591000, '貰う', 'ほんをもらいました。'],
  [123690000, '教える', 'えいごをおしえます。'],
  [133307000, '習う', 'えいごをならいます。'],
  [141116000, '貸す', 'ほんをかしました。'],
  [132356000, '借りる', 'ほんをかりました。'],
  [138483000, '切る', 'かみをきります。'],
  [140273000, '送る', 'にもつをおくります。'],
  [120761000, '掛ける', 'でんわをかけます。'], // かけます（電話を～）
  [132719000, '手', 'てでたべます。'],
  [147641000, '箸', 'はしでたべます。'],
  [157382099, 'はさみ', 'はさみできります。'], // はさみ [鋏]: the dictionary keeps it in kana
  [135008000, '消しゴム', 'けしゴムをかいます。'],
  [110157099, 'パソコン', 'パソコンをかいます。'],
  [131153000, '紙', 'かみをきります。'],
  [106152099, 'シャツ', 'シャツをかいます。'],
  [111684099, 'プレゼント', 'プレゼントをあげます。'],
  [119543000, '荷物', 'にもつをおくります。'],
  [100182000, 'お金', 'おかねをあげます。'],
  [138517000, '切符', 'きっぷをかいます。'],
  [149761000, '父', 'ちちにもらいました。'],
  [151499000, '母', 'ははにもらいました。'],
  [100259000, 'お父さん', 'おとうさんになにをあげますか。'],
  [100265000, 'お母さん', 'おかあさんになにをあげますか。'],
  [101248099, 'もう', 'もうごはんをたべました。'],
  [152711000, '未だ', 'ひるごはんはまだです。'], // まだ (usually kana)
  [100479099, 'これから', 'これからたべます。'],
  [107259099, 'スプーン', 'スプーンでたべます。'],
  [108989099, 'ナイフ', 'ナイフできります。'],
  [111011099, 'フォーク', 'フォークでたべます。'],
  [125068000, '携帯', 'ケータイでしゃしんをとります。'], // ケータイ（でんわ）: a spelling of 携帯
  [110818099, 'ファックス', 'ファックスでおくります。'],
  [110322099, 'パンチ', 'パンチをかいます。'],
  [112239099, 'ホッチキス', 'ホッチキスをかいます。'],
  [161084099, 'セロテープ', 'セロテープをかいます。'],
  [119450000, '花', 'はなをあげます。'],
  [104483099, 'クリスマス', 'クリスマスにあげます。'],
  [155317000, '旅行', 'りょこうのしゃしんです。'],
  [100250000, 'お土産', 'おみやげをもらいました。'],
  [113757099, 'ヨーロッパ', 'ヨーロッパへいきます。'],
];

const CYRILLIC = /[Ѐ-ӿ]/;

describeIfBuilt('words from a photo: the Agora lesson 7 page', () => {
  const { findPhotoWords } = require('../photoWords');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  const results = {};
  const read = async (name) => (results[name] ??= await findPhotoWords(fixture(name)));

  // Lines with no Japanese at all: the title, logo and header, and the translations on lines of their own.
  const OTHER_LINES = { 'agora-lesson7-rows.txt': 27, 'agora-lesson7-columns.txt': 48 };

  for (const name of Object.keys(OTHER_LINES)) {
    describe(name, () => {
      it('finds every table word, with the entry its kana and bracketed spelling read', async () => {
        const { words } = await read(name);
        const cells = words.filter((w) => w.from === 'cell');
        expect(cells.map((w) => [w.word.id, w.word.word])).toEqual(ROWS.map(([id, spelling]) => [id, spelling]));
      });

      it("pairs each word with its own row's example, without a translation", async () => {
        const { words } = await read(name);
        const cells = words.filter((w) => w.from === 'cell');
        expect(cells.map((w) => [w.word.word, w.example])).toEqual(
          ROWS.map(([, spelling, example]) => [spelling, { text: example, translation: '' }]),
        );
      });

      it('picks up none of the Bulgarian, and no words from the kana-only examples', async () => {
        const { words, missed, englishLines } = await read(name);
        expect(words.filter((w) => w.from === 'line')).toEqual([]);
        for (const w of words) {
          expect(w.text).not.toMatch(CYRILLIC);
          expect(w.example?.text ?? '').not.toMatch(CYRILLIC);
        }
        expect(missed).toEqual([]);
        expect(englishLines).toBe(OTHER_LINES[name]);
      });
    });
  }

  it('gives the same words and examples in both orders', async () => {
    const rows = await read('agora-lesson7-rows.txt');
    const columns = await read('agora-lesson7-columns.txt');
    const summary = ({ words }) => words.map((w) => [w.word.id, w.example?.text ?? null]);
    expect(summary(columns)).toEqual(summary(rows));
  });
});
