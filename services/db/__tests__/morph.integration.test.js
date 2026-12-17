/**
 * The morphological dictionary read through the shared `Database` interface (services/db/morph.ts) gives the same
 * analysis as the scratch file it was built from, and plugs into the breakdown. Skipped until `npm run db:build`,
 * `npm run parser:load -- 2.1.2` and `npm run parser:build` have been run.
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

const PARSER = path.resolve(__dirname, '../../../.etl-cache/parser');
const MORPH_DB = path.join(PARSER, 'morph.db');
const GSD = path.join(PARSER, 'ja_gsd-ud-test.conllu');
const built = hasDictionary && fs.existsSync(MORPH_DB) && fs.existsSync(path.join(PARSER, 'unidic-2.1.2.sqlite')) && fs.existsSync(GSD);

function sentences(count) {
  const out = [];
  let tokens = [];
  for (const line of fs.readFileSync(GSD, 'utf8').replace(/\r\n/g, '\n').split('\n')) {
    if (line === '') {
      if (tokens.length) out.push(tokens.join(''));
      tokens = [];
      if (out.length >= count) break;
    } else if (!line.startsWith('#')) {
      const f = line.split('\t');
      if (/^\d+$/.test(f[0])) tokens.push(f[1]);
    }
  }
  return out;
}

const shape = (morphemes) => morphemes.map((m) => [m.surface, m.start, m.pos.join('-'), m.lemma, m.reading, m.unknown].join('/'));

(built ? describe : describe.skip)('morphological dictionary in a database', () => {
  const { hasMorphDictionary, prepareMorphAnalysis } = require('../morph');
  const { analyse } = require('../../../utils/parse/lattice');
  const { openMorphDictionary } = require('../../../scripts/parser/nodeDictionary');
  let scratch;

  beforeAll(() => {
    scratch = openMorphDictionary('2.1.2');
  });
  afterAll(() => scratch.close());
  beforeEach(async () => {
    mockDb = createNodeDatabase();
    await mockDb.runAsync('ATTACH DATABASE ? AS morph', MORPH_DB);
  });

  it('is found when attached, and absent when not', async () => {
    expect(await hasMorphDictionary(mockDb)).toBe(true);
    const bare = createNodeDatabase();
    expect(await hasMorphDictionary(bare)).toBe(false);
    expect(await prepareMorphAnalysis(bare, ['私は学生です'])).toBeNull();
  });

  it('analyses 60 real sentences exactly like the scratch dictionary, in one batch', async () => {
    const texts = sentences(60);
    const analyser = await prepareMorphAnalysis(mockDb, texts);
    for (const text of texts) expect(shape(analyser(text))).toEqual(shape(analyse(text, scratch)));
  }, 120000);

  it('keeps cost rows between batches', async () => {
    const [a, b] = [['私は学生です。'], ['今日はいい天気ですね。']];
    const first = await prepareMorphAnalysis(mockDb, a);
    const second = await prepareMorphAnalysis(mockDb, b);
    expect(first(a[0]).map((m) => m.surface)).toEqual(['私', 'は', '学生', 'です', '。']);
    expect(second(b[0]).map((m) => m.surface)).toEqual(['今日', 'は', 'いい', '天気', 'です', 'ね', '。']);
  });

  it('plugs into the breakdown and fixes もっている', async () => {
    const { breakDownTexts } = require('../breakdown');
    const text = '彼は大きな家と車をもっている。';
    const words = (result) => result.pieces.filter((p) => p.kind === 'word').map((p) => `${p.text}=${p.match.word.word}`);
    const [plain] = await breakDownTexts([text]);
    const [hybrid] = await breakDownTexts([text], { prepareAnalysis: (t) => prepareMorphAnalysis(mockDb, t) });
    // The plain breakdown reads it right too since a kana form's rarely written homographs lose (utils/sentence.ts, `UK_BACKING_USES`).
    expect(words(plain)).toContain('もっている=持つ');
    expect(words(hybrid)).toContain('もっている=持つ');
  });
});
