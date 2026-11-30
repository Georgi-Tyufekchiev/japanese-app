/**
 * `npm run grammar:drill-eval -- [--out .etl-cache/grammar-drill-eval.txt] [--lessons 4,8,12,20] [--samples 16]
 * [--pool assets/grammar-drill-pool.json] [--notes <kanjiapp-lesson-notes.json>]`: sample items of the lesson grammar
 * drill per lesson, with counts, for the learner to judge (docs/grammar-drill.md, Verification). Jest runs the
 * TypeScript (services/db/__eval__/grammarDrill.sample.js), so the options go in an environment variable.
 */
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const lessons = option('lessons');
const samples = option('samples');
if ((lessons && !/^\d+(,\d+)*$/.test(lessons)) || (samples && !/^\d+$/.test(samples))) {
  console.error('Usage: npm run grammar:drill-eval -- [--out <file>] [--lessons 4,8,12,20] [--samples 16] [--pool <file>] [--notes <file>]');
  process.exit(1);
}

const root = path.resolve(__dirname, '..');
const options = {
  out: option('out'),
  pool: option('pool'),
  notes: option('notes'),
  lessons: lessons ? lessons.split(',').map(Number) : undefined,
  samples: samples ? Number(samples) : undefined,
};
const result = spawnSync(
  process.execPath,
  [path.join(root, 'node_modules', 'jest', 'bin', 'jest.js'), '--testMatch', '**/__eval__/grammarDrill.sample.js', '--silent=false'],
  { cwd: root, stdio: 'inherit', env: { ...process.env, GRAMMAR_DRILL_EVAL: JSON.stringify(options) } },
);
process.exit(result.status ?? 1);
