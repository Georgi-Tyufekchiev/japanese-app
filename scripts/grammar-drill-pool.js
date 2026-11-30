/**
 * `npm run grammar:drill-pool -- [--out assets/grammar-drill-pool.json]`: makes the lesson grammar drill's sentence pool
 * (docs/grammar-drill.md, Sentence pool). Rerun it when assets/dict-version.json changes, the breakdown is tuned or the
 * drill's rules change. Jest runs the TypeScript (services/db/__eval__/grammarDrill.pool.js), so the options go in an
 * environment variable.
 */
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const out = option('out');
if (args.length > 0 && !out) {
  console.error('Usage: npm run grammar:drill-pool -- [--out <file>]');
  process.exit(1);
}

const root = path.resolve(__dirname, '..');
const result = spawnSync(
  process.execPath,
  [path.join(root, 'node_modules', 'jest', 'bin', 'jest.js'), '--testMatch', '**/__eval__/grammarDrill.pool.js', '--silent=false'],
  { cwd: root, stdio: 'inherit', env: { ...process.env, GRAMMAR_DRILL_POOL: JSON.stringify({ out }) } },
);
process.exit(result.status ?? 1);
