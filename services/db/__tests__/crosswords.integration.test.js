/**
 * The shipped crossword files (reader/public/daily/crosswords, docs/daily-games.md 3.5) against the built dictionary:
 * made from this dict.db, every grid fair (each run of cells one entry matching its cells, no answer twice, every word
 * in the level's crossword pool) and stored so it unpacks to what was checked. Skipped until `npm run db:build` has run.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const ROOT = path.resolve(__dirname, '../../..');
const DIR = path.join(ROOT, 'reader/public/daily/crosswords');
const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('crossword files', () => {
  const pools = require('../dailyPools');
  const { checkCrossword, REST_DAYS } = require('../../../utils/daily/crossword');
  const { CROSSWORD_SIZE, checkCrosswordFile, unpackGrid } = require('../../../utils/daily/crosswordFile');
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/dict-version.json'), 'utf8')).version;

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it.each([5, 4, 3, 2, 1])('N%i: made from this dictionary, a fair grid every day', async (level) => {
    const file = JSON.parse(fs.readFileSync(path.join(DIR, `N${level}.json`), 'utf8'));
    expect(checkCrosswordFile(file)).toEqual([]);
    // A dictionary rebuild without `npm run daily:crosswords` fails here.
    expect(file.dictVersion).toBe(dict);
    expect(file.level).toBe(level);
    const pool = new Set((await pools.getCrosswordWords(level)).map((w) => w.wordId));
    const problems = [];
    const lastUsed = new Map();
    let early = 0;
    let uses = 0;
    file.grids.forEach((stored, i) => {
      const grid = unpackGrid(file, stored);
      for (const e of grid.entries) {
        if (lastUsed.has(e.answer) && i - lastUsed.get(e.answer) < REST_DAYS) early += 1;
        lastUsed.set(e.answer, i);
        uses += 1;
      }
      const current = grid.dict === dict;
      if (grid.size !== CROSSWORD_SIZE[level]) problems.push(`${grid.day}: ${grid.size} × ${grid.size}`);
      for (const p of checkCrossword(grid, (e) => !current || pool.has(e.wordId))) problems.push(`${grid.day}: ${p}`);
      if (i > 0 && grid.day <= file.grids[i - 1].day) problems.push(`${grid.day} out of order`);
    });
    expect(problems).toEqual([]);
    // An answer rests REST_DAYS before it comes back, but for the odd day no grid fills without one.
    expect(early / uses).toBeLessThan(0.02);
  }, 60000);
});
