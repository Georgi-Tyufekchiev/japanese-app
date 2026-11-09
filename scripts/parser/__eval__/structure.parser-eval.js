/**
 * `npm run parser:eval` (with the others): the phrase parser on sample sentences and the lyric files: the phrases, what
 * each depends on, and the sentence card's phrase labels with and without the parse. Written to
 * .etl-cache/structure-eval.txt. Needs `npm run parser:train`. docs/breakdown.md 6.6.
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
const WEIGHTS = path.join(CACHE, 'parser/structure.json');
const SAMPLES = [
  '昨日買った本を読んでいます。',
  '私が好きな歌手のコンサートに行きたい。',
  '彼は大きな家と車をもっている。',
  '雨が降っているので、今日は出かけません。',
  '先生に言われたことを忘れてしまった。',
  '森を抜ける小道があります。',
  'この車には楽にその山をのぼるだけの力がある。',
  '私は彼が来るのを待っていた。',
];

(hasDictionary && fs.existsSync(WEIGHTS) && fs.existsSync(path.join(CACHE, 'parser/unidic-2.1.2.sqlite')) ? describe : describe.skip)('structure', () => {
  it('writes the parses', async () => {
    const { breakDownTexts } = require('../../../services/db/breakdown');
    const { analyse } = require('../../../utils/parse/lattice');
    const { sentenceCards } = require('../../../utils/sentenceCard');
    const { openMorphDictionary } = require('../nodeDictionary');
    mockDb = createNodeDatabase();
    const morph = openMorphDictionary('2.1.2');
    const trained = JSON.parse(fs.readFileSync(WEIGHTS, 'utf8'));
    const structure = { split: new Map(trained.split), attach: new Map(trained.attach) };
    const lyrics = fs
      .readdirSync(CACHE)
      .filter((f) => /^lyrics\d*\.txt$/.test(f))
      .flatMap((f) => fs.readFileSync(path.join(CACHE, f), 'utf8').replace(/\r\n/g, '\n').split('\n'))
      .filter((l) => /[぀-ヿ一-鿿]/.test(l) && !/[A-Za-z]{3}/.test(l));
    const texts = [...SAMPLES, ...lyrics.slice(0, Number(process.env.LYRICS ?? 20))];
    const plain = await breakDownTexts(texts, { analyse: (t) => analyse(t, morph) });
    const parsed = await breakDownTexts(texts, { analyse: (t) => analyse(t, morph), structure });
    const out = texts.map((text, i) => {
      const b = parsed[i];
      const spans = b.phrases.map((p, k) => `${k}:${text.slice(p.start, p.end)}→${p.head}`).join('  ');
      const labels = (breakdown, opts) =>
        sentenceCards(breakdown.pieces, opts).map((c) => c.phrases.map((p) => `${p.text}[${p.label}${p.describes !== null ? ` ⇒${p.describes}` : ''}${p.clauseStart !== null ? ` clause@${p.clauseStart}` : ''}]`).join(' ')).join(' / ');
      return `${text}\n  parse:   ${spans}\n  card without: ${labels(plain[i], {})}\n  card with:    ${labels(b, { phrases: b.phrases })}`;
    });
    fs.writeFileSync(path.join(CACHE, 'structure-eval.txt'), out.join('\n'));
    morph.close();
  }, 300000);
});
