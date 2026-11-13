/**
 * Run through `npm run daily:narabekae` (scripts/daily-narabekae.js): makes Narabekae's pool, one file per level, into
 * `<out>/N<level>.json` (docs/daily-games.md 3.6). Rerun it when assets/dict-version.json changes or the breakdown is
 * tuned (the daily integration test says when a shipped file no longer matches). Needs the built dict.db. Not part of
 * `npm test`.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const ROOT = path.resolve(__dirname, '../../..');
const options = JSON.parse(process.env.DAILY_NARABEKAE || '{}');

/** One entry per line, so a rerun's diff shows what changed. */
function serialize(file) {
  const { entries, ...head } = file;
  return `${JSON.stringify(head).slice(0, -1)},"entries":[\n${entries.map((e) => JSON.stringify(e)).join(',\n')}\n]}\n`;
}

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('daily narabekae', () => {
  const pools = require('../dailyPools');
  const { NARABEKAE_FILE_FORMAT, checkNarabekaeFile } = require('../../../utils/daily/narabekae');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it('makes the pools', async () => {
    const out = path.resolve(ROOT, options.out || 'reader/public/daily/narabekae');
    const levels = options.levels || [5, 4, 3, 2, 1];
    const dictVersion = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/dict-version.json'), 'utf8')).version;
    // --analysis 2.1.2: break down as Onigi Reader does, chunks from the parser's phrases (docs/daily-games.md 3.6).
    const parser = options.analysis ? require('../../../scripts/parser/nodeParser').openParser(options.analysis) : null;
    if (options.analysis && !parser) throw new Error(`--analysis ${options.analysis}: run npm run parser:load -- ${options.analysis} and parser:train first`);
    fs.mkdirSync(out, { recursive: true });
    for (const level of levels) {
      const started = Date.now();
      const entries = await pools.getNarabekaeEntries(level, parser?.options);
      const file = { format: NARABEKAE_FILE_FORMAT, level, dictVersion, ...(parser ? { analysis: parser.version } : {}), entries };
      const problems = checkNarabekaeFile(file);
      if (problems.length > 0) throw new Error(`N${level}: ${problems.join('; ')}`);
      const target = path.join(out, `N${level}.json`);
      fs.writeFileSync(target, serialize(file));
      const patterns = new Map();
      for (const e of entries) if (e.patternId) patterns.set(e.patternId, (patterns.get(e.patternId) ?? 0) + 1);
      const spread = patterns.size > 0 ? `, ${patterns.size} of ${pools.narabekaePatterns(level).length} patterns (fewest ${Math.min(...patterns.values())})` : '';
      const kb = Math.round(fs.statSync(target).size / 1024);
      process.stdout.write(`N${level}: ${entries.length} sentences${spread} (${kb} KB, ${Date.now() - started} ms) → ${target}\n`);
    }
    parser?.close();
  }, 3600000);
});
