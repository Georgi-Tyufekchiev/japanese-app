/**
 * The bench of docs/db-performance.md D0: the seeded learner's hot paths with their time and statement count, next to
 * the budgets. Run it with `npm run db:bench` (scripts/db-bench.js); not part of `npm test`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');
const { seedLearner } = require('../__testSupport__/seedLearner');
const { runBudgetPaths } = require('../__testSupport__/budgetPaths');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

(hasDictionary ? it : it.skip)('times the hot database paths', async () => {
  const repeat = Math.max(1, Number(process.env.DB_BENCH_REPEAT) || 3);
  mockDb = createNodeDatabase();
  const started = Date.now();
  const seed = await seedLearner(mockDb);
  const seedMs = Date.now() - started;
  const rows = await runBudgetPaths(seed, mockDb, (db) => {
    mockDb = db;
  }, { repeat });
  const width = Math.max(...rows.map((r) => r.name.length));
  const lines = [
    '',
    `Seeded learner: ${seed.counts.reviews} reviews, ${seed.counts.cards} cards, ${seed.counts.writing} kanji in writing (seeded in ${seedMs} ms).`,
    `Median of ${repeat} runs, node:sqlite on this PC. The phone is slower: each statement is also a round trip.`,
    '',
    `${'Path'.padEnd(width)}  ${'Time (ms)'.padStart(10)}  ${'Statements'.padStart(10)}  ${'Rows written'.padStart(12)}`,
    ...rows.map(
      (r) =>
        `${r.name.padEnd(width)}  ${r.ms.toFixed(1).padStart(10)}  ${String(r.statements).padStart(10)}  ${String(r.rowsWritten).padStart(12)}`,
    ),
    '',
  ];
  process.stdout.write(`${lines.join('\n')}\n`);
}, 600000);
