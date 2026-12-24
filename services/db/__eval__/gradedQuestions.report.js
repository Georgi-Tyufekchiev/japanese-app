/** @jest-environment node */
/**
 * How many of the questions Reels and the gap game would ask are wrong, and how much there is to ask
 * (docs/japanese-quality.md 5). Read-only: a database in memory, the bundled dictionary, no network, nothing of the learner's.
 * Run it with `node scripts/japanese-quality/report.mjs`. REPORT_OUT: the JSON to write. REPORT_SETS: other sets of lines.
 */
const fs = require('node:fs');
const { createNodeDatabase } = require('../__testSupport__/nodeDatabase');
const { readLines } = require('../__testSupport__/beginnerLines');
const { measureGraded } = require('../__testSupport__/gradedQuestions');
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('../../lrclib', () => ({ ...jest.requireActual('../../lrclib'), getSongLyrics: jest.fn() }));

const SETS = (process.env.REPORT_SETS ?? 'beginnerLines,beginnerLinesHeldOut,beginnerLinesBlind,beginnerLinesFinal,beginnerLinesSecond,beginnerLinesThird,beginnerLinesFourth,beginnerLinesFifth').split(',');

it('reports the graded questions', async () => {
  mockDb = createNodeDatabase();
  const out = {};
  for (const [n, name] of SETS.entries()) {
    const lines = readLines(name);
    out[name] = { lines: lines.length, ...(await measureGraded(lines, 9100000 + n * 1000)) };
  }
  const drop = (key, value) => (key === 'all' ? undefined : value);
  fs.writeFileSync(process.env.REPORT_OUT, `${JSON.stringify(out, drop, 1)}\n`);
}, 300000);
