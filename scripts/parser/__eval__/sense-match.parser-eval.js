/**
 * `npm run parser:eval` (with the others): the gate of Q11, the sense that fits this line (docs/breakdown.md 7.8).
 * Free gold from the Tanaka corpus: its B lines name the JMdict sense of some words (`会う[01]`), and its A lines carry
 * the English. Each marked word is found in dict.db as the corpus ETL finds it (headword, then the reading or the
 * `(#ent_seq)` in brackets; one entry only), and `matchSense(word.senses, english)` must give that sense: the n-th
 * sense of the entry is index n - 1 of the senses dict.db stores. Words with one sense, and sense numbers past the
 * stored ones (dict.db keeps at most 6), are left out. The line's other words come from the breakdown, as in the reader
 * (word pieces of another entry; their senses are `others`). Bar: 90% right when it answers; coverage and the first-sense
 * baseline reported. SAMPLE=dev tunes on the sentences at offset 25 of every EVAL_EVERY; the default is the held-out
 * ones (offset 0), the same sample `breakdown:eval` uses. Written to .etl-cache/sense-match-<sample>.txt.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { createNodeDatabase, hasDictionary } = require('../../../services/db/__testSupport__/nodeDatabase');
const { EVAL_EVERY } = require('../../etl/sentences');

let mockDb;
jest.mock('../../../services/db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const CACHE = path.resolve(__dirname, '../../../.etl-cache');
const CORPUS = path.join(CACHE, 'examples.utf.gz');
const DICT = path.resolve(__dirname, '../../../assets/dict.db');
const SAMPLE = process.env.SAMPLE === 'dev' ? 'dev' : 'heldout';
const BAR = 0.9;
const BATCH = 400;

// As scripts/etl/sentences.js reads a B-line token, keeping the sense numbers: headword(reading or #entseq)[nn]{form}~
const TOKEN = /^([^()[\]{}~]+)(?:\(([^)]*)\))?((?:\[\d+\])*)(?:\{[^}]*\})?~?$/;

/** The sample's sentences with their English and B line, counted as scripts/etl/sentences.js counts them. */
function sample(text, offset) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let index = 0;
  for (let i = 0; i < lines.length - 1; i += 1) {
    const a = /^A: (.*?)\t(.*?)(?:#ID=.*)?$/.exec(lines[i]);
    if (!a || !lines[i + 1].startsWith('B: ')) continue;
    if (index % EVAL_EVERY === offset) out.push({ japanese: a[1].trim(), english: a[2].trim(), index: lines[i + 1].slice(3) });
    index += 1;
    i += 1;
  }
  return out;
}

const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : '-');
const tally = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
const top = (map, n = 20) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `  ${v}\t${k}`);

(hasDictionary && fs.existsSync(CORPUS) ? describe : describe.skip)('sense match', () => {
  it('names the sense the corpus names, when it answers', async () => {
    const { DatabaseSync } = require('node:sqlite');
    const { breakDownTexts } = require('../../../services/db/breakdown');
    const { matchSense } = require('../../../utils/senseMatch');
    mockDb = createNodeDatabase();
    const db = new DatabaseSync(DICT, { readOnly: true });
    const byForm = db.prepare('SELECT w.id, w.word, w.reading, w.senses FROM word_forms f JOIN words w ON w.id = f.word_id WHERE f.form = ?');
    const hasForm = db.prepare('SELECT 1 FROM word_forms WHERE word_id = ? AND form = ?');
    const sentences = sample(zlib.gunzipSync(fs.readFileSync(CORPUS)).toString('utf8'), SAMPLE === 'dev' ? 25 : 0);
    const breakdowns = [];
    for (let from = 0; from < sentences.length; from += BATCH)
      breakdowns.push(...(await breakDownTexts(sentences.slice(from, from + BATCH).map((x) => x.japanese))));

    const count = { marked: 0, several: 0, notFound: 0, ambiguous: 0, oneSense: 0, pastStored: 0, gold: 0 };
    const goldNumbers = new Map();
    let answered = 0;
    let right = 0;
    let firstRight = 0;
    let firstRightAnswered = 0;
    let moved = 0;
    let movedRight = 0;
    const wrong = [];
    const rightMoved = [];
    const wrongWords = new Map();
    for (const [k, s] of sentences.entries()) {
      const pieces = breakdowns[k].pieces.filter((p) => p.kind === 'word');
      for (const token of s.index.split(' ')) {
        const m = TOKEN.exec(token);
        if (!m || !m[3]) continue;
        count.marked += 1;
        const numbers = [...m[3].matchAll(/\[(\d+)\]/g)].map((x) => Number(x[1]));
        if (numbers.length > 1) {
          count.several += 1;
          continue;
        }
        const [headword, bracket] = [m[1], m[2]];
        let rows = byForm.all(headword);
        if (bracket?.startsWith('#')) rows = rows.filter((r) => Math.floor(r.id / 100) === Number(bracket.slice(1)));
        else if (bracket) rows = rows.filter((r) => r.reading === bracket || hasForm.get(r.id, bracket));
        const entries = new Set(rows.map((r) => Math.floor(r.id / 100)));
        if (entries.size === 0) {
          count.notFound += 1;
          continue;
        }
        if (entries.size > 1) {
          count.ambiguous += 1;
          continue;
        }
        const row = rows.find((r) => r.word === headword) ?? rows[0];
        const senses = JSON.parse(row.senses);
        const gold = numbers[0] - 1;
        if (senses.length < 2) {
          count.oneSense += 1;
          continue;
        }
        if (gold >= senses.length) {
          count.pastStored += 1;
          continue;
        }
        count.gold += 1;
        tally(goldNumbers, numbers[0] > 3 ? '4+' : String(numbers[0]));
        if (gold === 0) firstRight += 1;
        const entry = Math.floor(row.id / 100);
        const others = pieces.filter((p) => Math.floor(p.match.word.id / 100) !== entry).map((p) => p.match.word.senses);
        const got = matchSense(senses, s.english, others);
        if (got === null) continue;
        answered += 1;
        if (gold === 0) firstRightAnswered += 1;
        if (got > 0) moved += 1;
        const line = `  ${row.word}: gave ${got + 1} "${senses[got].glosses.slice(0, 3).join('; ')}", corpus ${gold + 1} "${senses[gold].glosses.slice(0, 3).join('; ')}"\n    ${s.japanese}  ${s.english}`;
        if (got === gold) {
          right += 1;
          if (got > 0) {
            movedRight += 1;
            rightMoved.push(line);
          }
        } else {
          wrong.push(line);
          tally(wrongWords, row.word);
        }
      }
    }
    db.close();
    const precision = answered ? right / answered : 0;

    const summary = [
      `sense match, ${SAMPLE} sample: ${sentences.length} sentences`,
      `gold: ${count.marked} marked words; ${count.several} with several numbers, ${count.notFound} not in dict.db, ${count.ambiguous} in more than one entry, ${count.oneSense} with one stored sense, ${count.pastStored} past the stored senses; ${count.gold} kept`,
      `  the corpus's sense: ${[...goldNumbers].sort().map(([k, v]) => `${k}: ${pct(v, count.gold)}`).join(', ')}`,
      `answers: ${answered} (coverage ${pct(answered, count.gold)}), right ${right}: precision ${pct(right, answered)} (bar ${pct(BAR, 1)})`,
      `  a later sense put first: ${moved}, right ${movedRight} (${pct(movedRight, moved)}); the first sense named: ${answered - moved}, right ${right - movedRight} (${pct(right - movedRight, answered - moved)})`,
      `baseline, always the first sense: ${pct(firstRight, count.gold)} of all kept; ${pct(firstRightAnswered, answered)} of the answered ones`,
    ];
    const report = [
      ...summary,
      '',
      'wrong, by word:',
      ...top(wrongWords),
      '',
      `wrong (${wrong.length}):`,
      ...wrong,
      '',
      `right, a later sense (${rightMoved.length}, the first 80):`,
      ...rightMoved.slice(0, 80),
    ];
    fs.writeFileSync(path.join(CACHE, `sense-match-${SAMPLE}.txt`), `${report.join('\n')}\n`);
    console.log(summary.join('\n'));
    expect(count.gold).toBeGreaterThan(1000);
    expect(precision).toBeGreaterThanOrEqual(BAR);
  });
});
