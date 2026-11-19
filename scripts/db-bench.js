/**
 * `npm run db:bench`: seeds a learner with about two years of use (services/db/__testSupport__/seedLearner.js) and
 * prints the time and statement count of the hot database paths (docs/db-performance.md). Not part of `npm test`.
 * Jest does the work (the services are TypeScript), in services/db/__eval__/db.bench.js.
 *
 *   npm run db:bench                 (median of 3 runs)
 *   DB_BENCH_REPEAT=5 npm run db:bench
 */
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const result = spawnSync(
  process.execPath,
  [path.join(root, 'node_modules', 'jest', 'bin', 'jest.js'), '--testMatch', '**/__eval__/db.bench.js', '--silent=false'],
  { cwd: root, stdio: 'inherit', env: process.env },
);
process.exit(result.status ?? 1);
