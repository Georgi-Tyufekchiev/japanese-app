/**
 * `npm run breakdown:eval` (with breakdown.eval.js): how many hand-judged kana forms the breakdown reads as the right
 * dictionary word, services/db/__eval__/readings.heldout.json. The "dev" lines may be tuned on; the "heldout" lines come from
 * the held-out sample of breakdown.eval.js and must never be tuned on: compare their count before and after a change.
 * CONTAMINATED (17 Dec 2026): the lines were chosen from the held-out sample by reading it, and the rare-homograph
 * penalty (0.07) was picked while looking at it, so these "heldout" lines no longer measure unseen data. A clean
 * set needs fresh lines the code has never been shown.
 * Needs the built dictionary (npm run db:build).
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
const { loadReadings, failures } = require('../__testSupport__/readingsCheck');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const LAST_RUN = path.resolve(__dirname, '../../../.etl-cache/readings-eval.json');

(hasDictionary ? describe : describe.skip)('readings of kana forms', () => {
  it('measures', async () => {
    mockDb = createNodeDatabase();
    const { breakDownTexts } = require('../breakdown');
    const data = loadReadings();
    const figures = {};
    const report = [];
    for (const set of ['dev', 'heldout']) {
      const items = data[set];
      const results = await breakDownTexts(items.map((i) => i.line), {});
      let passed = 0;
      results.forEach((result, k) => {
        const missed = failures(result.pieces, items[k].expect);
        if (missed.length === 0) passed += 1;
        else report.push(`  ${set}: ${items[k].line}  FAILS ${missed.join(', ')}`);
      });
      figures[set] = passed;
      figures[`${set}Total`] = items.length;
    }
    const last = fs.existsSync(LAST_RUN) ? JSON.parse(fs.readFileSync(LAST_RUN, 'utf8')) : null;
    const delta = (key) => (last && typeof last[key] === 'number' ? `  (was ${last[key]})` : '');
    console.log(
      [
        'Readings of kana forms (hand-judged lines)',
        `  dev lines passing:      ${figures.dev} of ${figures.devTotal}${delta('dev')}`,
        `  held-out lines passing: ${figures.heldout} of ${figures.heldoutTotal}${delta('heldout')}`,
        ...report,
      ].join('\n'),
    );
    fs.writeFileSync(LAST_RUN, JSON.stringify({ ...figures, at: new Date().toISOString() }, null, 1));
  }, 120000);
});
