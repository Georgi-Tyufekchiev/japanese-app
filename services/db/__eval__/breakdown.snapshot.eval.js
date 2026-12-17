/**
 * `npm run breakdown:snapshot -- <out.json>` (scripts/breakdownSnapshot.js sets BREAKDOWN_SNAPSHOT_OUT): the breakdown of
 * every EVERY-th Tatoeba sentence (offset OFFSET) under the current assets/dict.db, per line the pieces with the word
 * chosen, its reading and its inflection steps. Compare two snapshots with `npm run breakdown:diff`. Without the env
 * var this file does nothing, so `npm run breakdown:eval` is unaffected.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const OUT = process.env.BREAKDOWN_SNAPSHOT_OUT;
const CORPUS = path.resolve(__dirname, '../../../.etl-cache/examples.utf.gz');
const HYBRID = '2.1.2';
const HYBRID_FILE = path.resolve(__dirname, `../../../.etl-cache/parser/unidic-${HYBRID}.sqlite`);
const EVERY = 20;
const OFFSET = 7;
const BATCH = 250;

function sampleLines(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const sample = [];
  let index = 0;
  for (let i = 0; i < lines.length - 1; i += 1) {
    const a = /^A: (.*?)\t/.exec(lines[i]);
    if (!a || !lines[i + 1].startsWith('B: ')) continue;
    if (index % EVERY === OFFSET) sample.push(a[1]);
    index += 1;
    i += 1;
  }
  return sample;
}

function toPiece(p) {
  const piece = { t: p.text, k: p.kind };
  if (p.kind === 'word') {
    const { word } = p.match;
    Object.assign(piece, { id: word.id, w: word.word, r: word.reading, s: p.match.steps.join('>') });
  } else if (p.kind === 'grammar') piece.g = p.grammar.text;
  return piece;
}

async function dump(breakDownTexts, sample, options) {
  const out = [];
  for (let i = 0; i < sample.length; i += BATCH) {
    const results = await breakDownTexts(sample.slice(i, i + BATCH), options);
    results.forEach((r, k) => out.push({ ja: sample[i + k], pieces: r.pieces.map(toPiece) }));
  }
  return out;
}

(OUT && hasDictionary && fs.existsSync(CORPUS) ? describe : describe.skip)('breakdown snapshot', () => {
  it('writes the snapshot', async () => {
    mockDb = createNodeDatabase();
    const { breakDownTexts } = require('../breakdown');
    const sample = sampleLines(zlib.gunzipSync(fs.readFileSync(CORPUS)).toString('utf8'));
    const variants = { base: await dump(breakDownTexts, sample, {}) };
    if (fs.existsSync(HYBRID_FILE)) {
      const { analyse } = require('../../../utils/parse/lattice');
      const { openMorphDictionary } = require('../../../scripts/parser/nodeDictionary');
      const morph = openMorphDictionary(HYBRID);
      variants.hybrid = await dump(breakDownTexts, sample, { analyse: (text) => analyse(text, morph) });
    }
    fs.writeFileSync(OUT, JSON.stringify({ format: 1, every: EVERY, offset: OFFSET, variants }, null, 0).replace(/\},\{"ja"/g, '},\n{"ja"'));
    console.log(`snapshot: ${sample.length} lines, variants ${Object.keys(variants).join('+')}`);
  }, 900000);
});
