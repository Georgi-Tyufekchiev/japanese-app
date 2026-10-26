/**
 * `npm run breakdown:eval`: how well the sentence breakdown agrees with the Tanaka corpus' own word index
 * (its B lines), over a fixed held-out sample (every EVAL_EVERY-th sentence; learned statistics must never
 * train on these). Prints the figures, the change since the last run and the most frequent disagreements.
 * Not part of `npm test`. Needs .etl-cache/examples.utf.gz (downloaded by `npm run db:build`).
 *
 * The corpus and the breakdown split some things differently by convention (it keeps set phrases, KanjiApp folds
 * helpers into the verb), so 100% is out of reach: compare runs, not absolute numbers. docs/pc-reader.md 6.8.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
const { parseIndexToken } = require('../../../scripts/etl/sentences');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const CACHE = path.resolve(__dirname, '../../../.etl-cache');
const CORPUS = path.join(CACHE, 'examples.utf.gz');
const LAST_RUN = path.join(CACHE, 'breakdown-eval.json');
/** The held-out sample: every 50th indexed sentence (~2,950). */
const EVAL_EVERY = 50;
const BATCH = 250;

/** The held-out sentences with their indexed words. Exported for the statistics step, which must skip them. */
function heldOutSample(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const sample = [];
  let index = 0;
  for (let i = 0; i < lines.length - 1; i += 1) {
    const a = /^A: (.*?)\t/.exec(lines[i]);
    if (!a || !lines[i + 1].startsWith('B: ')) continue;
    if (index % EVAL_EVERY === 0) {
      const tokens = lines[i + 1].slice(3).trim().split(' ').map(parseIndexToken).filter(Boolean);
      sample.push({ ja: a[1], tokens });
    }
    index += 1;
    i += 1;
  }
  return sample;
}

/** Whether a corpus token names the dictionary word a breakdown piece was matched to. */
function sameWord(token, word) {
  if (token.entSeq !== null) return Math.floor(word.id / 100) === token.entSeq;
  if (token.headword === word.word || token.headword === word.reading) return true;
  if (token.reading && token.reading === word.reading) return true;
  return token.surface === word.word;
}

function compare(result, tokens) {
  const words = result.pieces.filter((p) => p.kind === 'word');
  const grammar = result.pieces.filter((p) => p.kind === 'grammar');
  const usedWords = new Set();
  const usedGrammar = new Set();
  const missed = [];
  let found = 0;
  let folded = 0;
  for (const token of tokens) {
    const w = words.findIndex((p, k) => !usedWords.has(k) && sameWord(token, p.match.word));
    if (w >= 0) {
      usedWords.add(w);
      found += 1;
      continue;
    }
    const g = grammar.findIndex((p, k) => !usedGrammar.has(k) && (p.text === token.surface || p.text === token.headword));
    if (g >= 0) {
      usedGrammar.add(g);
      found += 1;
      continue;
    }
    // Helpers folded into a conjugated word on purpose (勉強しています = 勉強 + する + ている + ます).
    if (words.some((p) => p.match.steps.length > 0 && p.text.includes(token.surface) && p.text !== token.surface)) {
      folded += 1;
      found += 1;
      continue;
    }
    missed.push(token.headword);
  }
  const extra = words.filter((_, k) => !usedWords.has(k)).map((p) => `${p.text}=${p.match.word.word}`);
  return { tokens: tokens.length, found, folded, missed, words: words.length, agreed: usedWords.size, extra };
}

const pct = (a, b) => (b === 0 ? 0 : Math.round((1000 * a) / b) / 10);

(hasDictionary && fs.existsSync(CORPUS) ? describe : describe.skip)('breakdown against the Tanaka corpus', () => {
  it('measures', async () => {
    mockDb = createNodeDatabase();
    const { breakDownTexts } = require('../breakdown');
    const sample = heldOutSample(zlib.gunzipSync(fs.readFileSync(CORPUS)).toString('utf8'));

    const totals = { tokens: 0, found: 0, folded: 0, words: 0, agreed: 0, complete: 0 };
    const missed = new Map();
    const extra = new Map();
    const started = Date.now();
    for (let i = 0; i < sample.length; i += BATCH) {
      const chunk = sample.slice(i, i + BATCH);
      const results = await breakDownTexts(chunk.map((s) => s.ja));
      results.forEach((result, j) => {
        const c = compare(result, chunk[j].tokens);
        totals.tokens += c.tokens;
        totals.found += c.found;
        totals.folded += c.folded;
        totals.words += c.words;
        totals.agreed += c.agreed;
        if (c.missed.length === 0) totals.complete += 1;
        for (const m of c.missed) missed.set(m, (missed.get(m) ?? 0) + 1);
        for (const e of c.extra) extra.set(e, (extra.get(e) ?? 0) + 1);
      });
    }
    const ms = Date.now() - started;

    const figures = {
      sentences: sample.length,
      recall: pct(totals.found, totals.tokens),
      precision: pct(totals.agreed, totals.words),
      complete: pct(totals.complete, sample.length),
      msPerSentence: Math.round((10 * ms) / sample.length) / 10,
    };
    const last = fs.existsSync(LAST_RUN) ? JSON.parse(fs.readFileSync(LAST_RUN, 'utf8')) : null;
    const delta = (key) => {
      if (!last || typeof last[key] !== 'number') return '';
      const d = Math.round(10 * (figures[key] - last[key])) / 10;
      return d === 0 ? '  (=)' : `  (${d > 0 ? '+' : ''}${d})`;
    };
    const top = (map, n) =>
      [...map]
        .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
        .slice(0, n)
        .map(([k, count]) => `${k}×${count}`)
        .join('  ');

    console.log(
      [
        `Breakdown vs Tanaka corpus index, ${figures.sentences} held-out sentences (${figures.msPerSentence} ms each)`,
        `  corpus words found (recall):            ${figures.recall}%${delta('recall')}`,
        `  breakdown words agreed (precision):     ${figures.precision}%${delta('precision')}`,
        `  sentences with every corpus word found: ${figures.complete}%${delta('complete')}`,
        `  (helpers folded into a conjugated word, counted as found: ${totals.folded})`,
        `Most missed corpus words:\n  ${top(missed, 30)}`,
        `Most frequent breakdown words the corpus doesn't have:\n  ${top(extra, 30)}`,
      ].join('\n'),
    );
    fs.writeFileSync(LAST_RUN, JSON.stringify({ ...figures, at: new Date().toISOString() }, null, 1));
  }, 600000);
});

module.exports = { heldOutSample, EVAL_EVERY };
