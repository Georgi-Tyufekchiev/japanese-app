/**
 * People's names in the breakdown (docs/pc-sources.md V11): spoken lines with names, with and without the names
 * dictionary attached, plus the lookups that must not change. Skipped until `npm run db:build` and
 * `npm run names:build` have been run.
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

const NAMES = path.resolve(__dirname, '../../../.etl-cache/names.db');
const describeIfBuilt = hasDictionary && fs.existsSync(NAMES) ? describe : describe.skip;

/** "piece=dictionary word" for words, "piece=名(reading)" for names, "piece=?" for unknown; punctuation dropped. */
function summary(breakdown) {
  return breakdown.pieces
    .filter((p) => p.kind !== 'punctuation')
    .map((p) => {
      if (p.kind === 'word') return `${p.text}=${p.match.word.word}`;
      if (p.kind !== 'unknown') return p.text;
      return p.name ? `${p.text}=名${p.name.readings.length > 0 ? `(${p.name.readings[0]})` : ''}` : `${p.text}=?`;
    })
    .join(' ');
}

async function withNames() {
  mockDb = createNodeDatabase();
  await mockDb.runAsync('ATTACH DATABASE ? AS names', NAMES);
  return require('../breakdown');
}

describeIfBuilt('breakdown with the names dictionary', () => {
  it.each([
    ['田中さんは学生です。', '田中=名(たなか) さん=さん は 学生=学生 です'],
    ['五条先生、おはようございます。', '五条=名(ごじょう) 先生=先生 おはようございます=おはようございます'],
    ['美咲ちゃんと遊んだ。', '美咲=名(みさき) ちゃんと=ちゃんと 遊んだ=遊ぶ'],
    ['マイケルは日本語が上手です。', 'マイケル=名 は 日本語=日本語 が 上手です=上手'],
    ['山田くんに会った。', '山田=名(やまだ) くん=君 に 会った=会う'],
    ['佐藤さんの家に行く。', '佐藤=名(さとう) さん=さん の 家=家 に 行く=行く'],
    ['花子は笑った。', '花子=名(はなこ) は 笑った=笑う'],
    ['健太と翔太は兄弟です。', '健太=名(けんた) と 翔太=名(しょうた) は 兄弟=兄弟 です'],
    ['佐々木さんは医者です。', '佐々木=名(ささき) さん=さん は 医者=医者 です'],
    ['ジョンさんが来ました。', 'ジョン=名 さん=さん が 来ました=来る'],
    ['木村拓哉のファンです。', '木村拓哉=名(きむらたくや) の ファン=ファン です'],
  ])('%s', async (text, expected) => {
    const { breakDownTexts } = await withNames();
    const [named] = await breakDownTexts([text]);
    expect(summary(named)).toBe(expected);
  });

  it('is a name, not a word to learn: an unknown piece with the name on it', async () => {
    const { breakDownTexts } = await withNames();
    const [named] = await breakDownTexts(['田中さんは学生です。']);
    const piece = named.pieces[0];
    expect(piece.kind).toBe('unknown');
    expect(piece.name.kinds).toContain('surname');
    expect(piece.furigana).toEqual([{ text: '田中', reading: 'たなか' }]);
  });

  it('puts the usual reading first: UniDic ranks the readings of the person names it knows', async () => {
    const { breakDownTexts } = await withNames();
    const [named] = await breakDownTexts(['花子と恵子と洋子と渡辺が来た。']);
    const readings = Object.fromEntries(named.pieces.filter((p) => p.kind === 'unknown' && p.name).map((p) => [p.text, p.name.readings[0]]));
    expect(readings).toEqual({ 花子: 'はなこ', 恵子: 'けいこ', 洋子: 'ようこ', 渡辺: 'わたなべ' });
  });

  it('leaves words, katakana runs and ordinary sentences alone', async () => {
    const { breakDownTexts } = await withNames();
    const plainDb = createNodeDatabase();
    const sentences = ['私は日本人です。', '彼は大学生で、今日も学校へ行く。', '東京タワーに行きたい。', 'カタリナは笑った。', 'トキメキだけ感じる。'];
    const withNames_ = await breakDownTexts(sentences);
    mockDb = plainDb;
    const without = await require('../breakdown').breakDownTexts(sentences);
    // カタリナ is no name in JMnedict; the others are not names either way.
    expect(withNames_.map(summary)).toEqual(without.map(summary));
  });

  it('lets a reading in the text win over the guess', async () => {
    const { breakDownTexts } = await withNames();
    const [named] = await breakDownTexts(['佐藤[さいとう]さんの家に行く。']);
    const piece = named.pieces[0];
    expect(piece.name.readings).toEqual(['さいとう']);
    expect(piece.furigana).toEqual([{ text: '佐藤', reading: 'さいとう' }]);
  });

  it('knows only the common family names (utils/commonNames.ts) when no names dictionary is attached', async () => {
    mockDb = createNodeDatabase();
    const [common, rare] = await require('../breakdown').breakDownTexts(['田中さんは学生です。', '五条先生、おはようございます。']);
    expect(summary(common)).toBe('田中=名(たなか) さん=さん は 学生=学生 です');
    expect(summary(rare)).not.toContain('名');
  });
});
