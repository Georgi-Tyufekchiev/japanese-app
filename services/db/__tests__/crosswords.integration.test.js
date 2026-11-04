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
  const { checkCrossword } = require('../../../utils/daily/crossword');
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
    file.grids.forEach((stored, i) => {
      const grid = unpackGrid(file, stored);
      const current = grid.dict === dict;
      if (grid.size !== CROSSWORD_SIZE[level]) problems.push(`${grid.day}: ${grid.size} × ${grid.size}`);
      for (const p of checkCrossword(grid, (e) => !current || pool.has(e.wordId))) problems.push(`${grid.day}: ${p}`);
      if (i > 0 && grid.day <= file.grids[i - 1].day) problems.push(`${grid.day} out of order`);
    });
    expect(problems).toEqual([]);
  }, 60000);
});
