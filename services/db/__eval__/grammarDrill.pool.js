/**
 * Run through `npm run grammar:drill-pool` (scripts/grammar-drill-pool.js): makes the lesson grammar drill's sentence
 * pool, `assets/grammar-drill-pool.json` (docs/grammar-drill.md, Sentence pool). Rerun it when
 * assets/dict-version.json changes, the breakdown is tuned or the drill's rules change (grammarDrill.integration.test.js
 * says when the shipped file no longer matches). Needs the built dict.db. Not part of `npm test`.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));

const ROOT = path.resolve(__dirname, '../../..');
const options = JSON.parse(process.env.GRAMMAR_DRILL_POOL || '{}');

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('grammar drill pool', () => {
  const pool = require('../grammarDrillPool');

  beforeAll(() => {
    mockDb = createNodeDatabase();
  });

  it('makes the pool', async () => {
    const started = Date.now();
    const target = path.resolve(ROOT, options.out || 'assets/grammar-drill-pool.json');
    const dictVersion = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/dict-version.json'), 'utf8')).version;
    let shown = 0;
    const entries = await pool.getGrammarDrillPoolEntries((done, total) => {
      if (done - shown >= 10000 || done === total) {
        shown = done;
        process.stdout.write(`${done} / ${total} sentences\n`);
      }
    });
    fs.writeFileSync(target, pool.serializeGrammarDrillPool({ format: pool.GRAMMAR_DRILL_POOL_FORMAT, dictVersion, entries }));
    const kb = Math.round(fs.statSync(target).size / 1024);
    process.stdout.write(`${entries.length} sentences (${kb} KB, ${Math.round((Date.now() - started) / 1000)} s) → ${target}\n`);
  }, 3600000);
});
