/**
 * Run through `npm run daily:crosswords` (scripts/daily-crosswords.js): makes the crossword grids, one a day per level,
 * into `<out>/N<level>.json` (docs/daily-games.md 3.5). A rerun keeps the days already in a file and adds days up to
 * `days` after today; after a dictionary rebuild it keeps the grids up to today (one may be in play) and makes the rest
 * again. Needs the built dict.db. Not part of `npm test`.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const ROOT = path.resolve(__dirname, '../../..');
const options = JSON.parse(process.env.DAILY_CROSSWORDS || '{}');
/** Days of answers a new grid avoids where it can. */
const RECENT_DAYS = 30;

function localToday() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** One grid per line, so a rerun's diff shows the days added. */
function serialize(file) {
  const { grids, ...head } = file;
  return `${JSON.stringify(head).slice(0, -1)},"grids":[\n${grids.map((g) => JSON.stringify(g)).join(',\n')}\n]}\n`;
}

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('daily crosswords', () => {
  const pools = require('../dailyPools');
  const { addDays, dayNumber } = require('../../../utils/daily/rotation');
  const { generateCrossword, checkCrossword, REST_DAYS } = require('../../../utils/daily/crossword');
  const { CROSSWORD_FILE_FORMAT, CROSSWORD_SIZE, checkCrosswordFile, packGrid, unpackGrid } = require('../../../utils/daily/crosswordFile');
  const { CROSSWORD_TEMPLATES } = require('../../../utils/daily/crosswordTemplates');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it('makes the grids', async () => {
    const out = path.resolve(ROOT, options.out || 'reader/public/daily/crosswords');
    const days = options.days || 400;
    const today = options.start || localToday();
    const levels = options.levels || [5, 4, 3, 2, 1];
    const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/dict-version.json'), 'utf8')).version;
    fs.mkdirSync(out, { recursive: true });

    for (const level of levels) {
      const started = Date.now();
      const file = path.join(out, `N${level}.json`);
      let existing = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
      if (existing && checkCrosswordFile(existing).length > 0) existing = null;

      let start = today;
      let grids = [];
      if (existing) {
        const todayIndex = dayNumber(today) - dayNumber(existing.start);
        if (existing.dictVersion === dict) {
          start = existing.start;
          grids = existing.grids;
        } else if (todayIndex >= 0) {
          // A new dictionary: keep what may already be played, make the rest from it. A kept grid names the dictionary
          // it was made from (unmarked, it would count as made from the new one).
          start = existing.start;
          grids = existing.grids
            .slice(0, Math.min(existing.grids.length, todayIndex + 1))
            .map((g) => ({ day: g.day, dict: g.dict ?? existing.dictVersion, ...g }));
        }
      }
      const end = dayNumber(today) - dayNumber(start) + days;
      const words = await pools.getCrosswordWords(level);
      const pool = new Set(words.map((w) => w.wordId));
      const templates = CROSSWORD_TEMPLATES[CROSSWORD_SIZE[level]];
      const made = grids.length;
      for (let i = grids.length; i < end; i += 1) {
        const day = addDays(start, i);
        const recent = new Map();
        for (const g of grids.slice(-RECENT_DAYS))
          for (const e of unpackGrid({ level, dictVersion: dict }, g).entries) recent.set(e.answer, (recent.get(e.answer) ?? 0) + 1);
        const rested = new Set();
        for (const g of grids.slice(-REST_DAYS)) for (const e of unpackGrid({ level, dictVersion: dict }, g).entries) rested.add(e.answer);
        const grid = generateCrossword(day, level, templates, words, dict, recent, rested);
        if (!grid) throw new Error(`No crossword for ${day} at N${level}`);
        const problems = checkCrossword(grid, (e) => pool.has(e.wordId));
        if (problems.length > 0) throw new Error(`${day} N${level}: ${problems.join('; ')}`);
        const stored = packGrid(grid, dict, level);
        // What the reader will unpack must be the grid that was checked.
        expect(unpackGrid({ level, dictVersion: dict }, stored)).toEqual(grid);
        grids.push(stored);
      }
      fs.writeFileSync(file, serialize({ format: CROSSWORD_FILE_FORMAT, level, dictVersion: dict, start, grids }));
      const kb = Math.round(fs.statSync(file).size / 1024);
      process.stdout.write(
        `N${level}: ${grids.length - made} new, ${grids.length} days from ${start} (${kb} KB, ${Date.now() - started} ms) → ${file}\n`,
      );
    }
  }, 3600000);
});
