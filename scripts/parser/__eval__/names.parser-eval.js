/**
 * `npm run parser:eval` (with the others): the names probe. Breaks down spoken lines that carry names with and without
 * names.db (`npm run names:build`) attached and writes both to .etl-cache/names-eval.txt. docs/pc-sources.md V11.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../../../services/db/__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../../../services/db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const CACHE = path.resolve(__dirname, '../../../.etl-cache');
const NAMES = path.join(CACHE, 'names.db');
const LINES = [
  '田中さんは学生です。', '五条先生、おはようございます。', '美咲ちゃんと遊んだ。', 'マイケルは日本語が上手です。',
  '山田くんに会った。', '佐藤さんの家に行く。', '鈴木先生に聞いてください。', '花子は笑った。', '恵子さんは元気ですか。',
  '健太と翔太は兄弟です。', 'ジョンさんが来ました。', 'メアリーは先生です。', '高橋さんと渡辺さんが話している。',
  '新宿で小林さんに会った。', '真知子と洋子は友達だ。', '佐々木さんは医者です。', 'カタリナは笑った。', '大翔が走った。',
  '破廉恥な行為だ。', '私は日本人です。', '彼は大学生で、今日も学校へ行く。', '木村拓哉のファンです。', '東京タワーに行きたい。',
];
const show = (b) => b.pieces.filter((p) => p.kind !== 'punctuation').map((p) => p.text + (p.kind === 'word' ? `=${p.match.word.word}` : p.kind === 'unknown' ? (p.name ? `=名(${p.name.kinds.join('/')}:${p.name.readings.join('|')})` : '=?') : '')).join(' ');

(hasDictionary && fs.existsSync(NAMES) ? describe : describe.skip)('names probe', () => {
  it('writes the lines', async () => {
    const { breakDownTexts } = require('../../../services/db/breakdown');
    mockDb = createNodeDatabase();
    const plain = await breakDownTexts(LINES);
    mockDb = createNodeDatabase();
    await mockDb.runAsync('ATTACH DATABASE ? AS names', NAMES);
    const named = await breakDownTexts(LINES);
    // The reader runs both dictionaries: names with the morphological second opinion.
    const { analyse } = require('../../../utils/parse/lattice');
    const { openMorphDictionary } = require('../nodeDictionary');
    const morph = openMorphDictionary('2.1.2');
    const both = await breakDownTexts(LINES, { analyse: (t) => analyse(t, morph) });
    morph.close();
    fs.writeFileSync(
      path.join(CACHE, 'names-eval.txt'),
      LINES.map((l, i) => `${l}\n  without: ${show(plain[i])}\n  with:    ${show(named[i])}\n  with morphology: ${show(both[i])}`).join('\n'),
    );
  }, 120000);
});
