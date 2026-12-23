/**
 * `npm run tatoeba:link` (docs/tatoeba.md 8.2): the phone's sentence breakdown (no hybrid), with its corrections
 * (__testSupport__/linkChain.js), over every Japanese Tatoeba
 * line that has English and no Tanaka index line, on the current assets/dict.db (`DICT_DB=` for another copy), written
 * to .etl-cache/tatoeba/links.jsonl for db:build (scripts/etl/tatoebaLinks.js). About 3-4 minutes; needs the Tatoeba
 * exports in .etl-cache/tatoeba/ (`npm run db:build` downloads them once T3 reads them, or see tatoeba.md 2).
 * `LIMIT=n` links only the first n lines and writes to links.sample.jsonl instead, so a trial never replaces the file.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase } = require('../../../services/db/__testSupport__/nodeDatabase');
const { linkRecord, linksFile, readCandidates } = require('../tatoebaLinks');

let mockDb;
jest.mock('../../../services/db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const CACHE = path.resolve(__dirname, '../../../.etl-cache');
const LIMIT = Number(process.env.LIMIT ?? Infinity);
const BATCH = 250;
const OUT = Number.isFinite(LIMIT) ? path.join(path.dirname(linksFile(CACHE)), 'links.sample.jsonl') : linksFile(CACHE);

it('links the Tatoeba lines that the index does not cover', async () => {
  mockDb = createNodeDatabase();
  const { breakDownTexts } = require('../../../services/db/breakdown');
  const { correctedPieces } = require('../__testSupport__/linkChain');
  const started = Date.now();
  const lines = readCandidates(CACHE).slice(0, LIMIT);
  console.log(`${lines.length} lines to link (read in ${Math.round((Date.now() - started) / 1000)} s)`);

  const part = `${OUT}.part`;
  const out = fs.openSync(part, 'w');
  let words = 0;
  let unknown = 0;
  let clean = 0;
  const linking = Date.now();
  try {
    for (let i = 0; i < lines.length; i += BATCH) {
      const chunk = lines.slice(i, i + BATCH);
      const results = await correctedPieces(await breakDownTexts(chunk.map((s) => s.text)));
      const records = results.map((pieces, j) => {
        const record = linkRecord(chunk[j].id, chunk[j].text, pieces);
        const parsed = JSON.parse(record);
        words += parsed.words.length;
        unknown += parsed.unknown;
        if (parsed.unknown === 0) clean += 1;
        return record;
      });
      fs.writeSync(out, `${records.join('\n')}\n`);
      if (i % 10000 === 0) console.log(`${i} lines, ${Math.round((Date.now() - linking) / 1000)} s`);
    }
  } finally {
    fs.closeSync(out);
  }
  fs.renameSync(part, OUT);

  const seconds = Math.round((Date.now() - linking) / 1000);
  console.log(
    `linked ${lines.length} lines in ${seconds} s: ${words} word pieces (${(words / lines.length).toFixed(2)} a line), ` +
      `${(unknown / lines.length).toFixed(3)} unknown pieces a line, ${clean} lines with none (${((100 * clean) / lines.length).toFixed(1)}%) -> ${path.relative(CACHE, OUT)}`,
  );
  expect(lines.length).toBeGreaterThan(0);
}, 1e8);
